import { Inject, Injectable, OnModuleInit } from '@nestjs/common'
import { ClientGrpcProxy } from '@nestjs/microservices'
import DataLoader from 'dataloader'
import { GraphQLResolveInfo, OperationTypeNode } from 'graphql'
import { lastValueFrom, Observable } from 'rxjs'

import { IQuery } from '../commons/commons.interface'
import { CommentsConnection } from '../comments/comment.model'
import { ICommentsService } from '../comments/comments.interface'
import { notFoundError } from '../graphql/errors'
import { Post, PostsConnection } from '../posts/post.model'
import { IPostsService } from '../posts/posts.interface'
import { User } from '../users/user.model'
import { IUsersService } from '../users/users.interface'
import { MAX_PAGE_SIZE } from '../utils/query.utils'
import { USERS_SERVICE_CLIENT, USERS_SERVICE } from '../users/users.constants'
import { POSTS_SERVICE_CLIENT, POSTS_SERVICE } from '../posts/posts.constants'
import { COMMENTS_SERVICE_CLIENT, COMMENTS_SERVICE } from '../comments/comments.constants'

/**
 * The most keys one call to a microservice loads: the records of one page of a connection field, which is at most
 * MAX_PAGE_SIZE long. The microservices refuse a findManyBatch with more values than that.
 */
export const MAX_BATCH_SIZE = MAX_PAGE_SIZE

interface IFindManyService<T> {
  findMany(query: IQuery): Observable<{ edges: { node: T }[] }>
}

/** A loader that hands at most MAX_BATCH_SIZE keys to `load` at a time. */
const batched = <T>(load: (keys: string[]) => Promise<(T | Error)[]>): DataLoader<string, T> => new DataLoader<string, T>(async (keys) => load([...keys]), { maxBatchSize: MAX_BATCH_SIZE })

/**
 * Loads records by id with one findMany call per batch, `id in [...]`. A record that does not exist fails its own
 * load with NOT_FOUND, as findUnique would.
 */
const byId = <T extends { id: string }>(service: IFindManyService<T>): DataLoader<string, T> =>
  batched<T>(async (ids) => {
    const { edges } = await lastValueFrom(service.findMany({ where: JSON.stringify({ id: { in: ids } }), take: ids.length }))
    const found = new Map(edges.map(({ node }) => [node.id, node]))

    return ids.map((id) => found.get(id) ?? notFoundError())
  })

/**
 * The DataLoaders of one GraphQL operation: the records it loads by id, and the connections it loads for many
 * parents at once. Each connection field has a loader per query (search, filter, order and page), since only the
 * parents of a batch may differ.
 */
export class OperationLoaders {
  readonly users: DataLoader<string, User>

  readonly posts: DataLoader<string, Post>

  private readonly connections = new Map<string, DataLoader<string, unknown>>()

  constructor(private readonly services: { users: IUsersService; posts: IPostsService; comments: ICommentsService }) {
    this.users = byId(services.users)
    this.posts = byId(services.posts)
  }

  /** The posts of many parents, such as the posts of many authors (`field` is author), all with the same query. */
  postsBy(field: 'author', query: IQuery): DataLoader<string, PostsConnection> {
    return this.connection(POSTS_SERVICE, field, query, (values) => lastValueFrom(this.services.posts.findManyBatch({ query, field, values })))
  }

  /** The comments of many parents, such as the comments of many posts (`field` is post), all with the same query. */
  commentsBy(field: 'author' | 'post', query: IQuery): DataLoader<string, CommentsConnection> {
    return this.connection(COMMENTS_SERVICE, field, query, (values) => lastValueFrom(this.services.comments.findManyBatch({ query, field, values })))
  }

  private connection<T>(name: string, field: string, query: IQuery, load: (values: string[]) => Promise<{ results: T[] }>): DataLoader<string, T> {
    const key = JSON.stringify([name, field, query])

    if (!this.connections.has(key))
      this.connections.set(
        key,
        batched(async (values) => (await load(values)).results)
      )

    return this.connections.get(key) as DataLoader<string, T>
  }
}

/**
 * What a set of loaders serves, so that what one has cached is never served where it may be out of date, or to
 * another user: one query operation; each root field of a mutation, which runs after the changes of the ones before
 * it; each event of a subscription, which may come long after the one before.
 */
const scopeOf = (context: object, info: GraphQLResolveInfo): { scope: object; key: string } => {
  const { operation } = info.operation

  // Graphql-js executes each event of a subscription with the event as the root value
  if (operation === OperationTypeNode.SUBSCRIPTION) return { scope: typeof info.rootValue === 'object' && info.rootValue !== null ? info.rootValue : {}, key: '' }

  if (operation === OperationTypeNode.MUTATION) {
    let path = info.path

    while (path.prev) path = path.prev

    return { scope: context, key: String(path.key) }
  }

  return { scope: context, key: '' }
}

/**
 * Batches the calls that the fields of an operation make to the microservices: the authors of a page of posts take
 * one call to the users service, not one per post. The loaders belong to the operation (its GraphQL context), never
 * to the gateway, so that nothing one user loads is served to another.
 */
@Injectable()
export class DataLoaders implements OnModuleInit {
  constructor(
    @Inject(USERS_SERVICE_CLIENT)
    private readonly usersServiceClient: ClientGrpcProxy,

    @Inject(POSTS_SERVICE_CLIENT)
    private readonly postsServiceClient: ClientGrpcProxy,

    @Inject(COMMENTS_SERVICE_CLIENT)
    private readonly commentsServiceClient: ClientGrpcProxy
  ) {}

  private services: { users: IUsersService; posts: IPostsService; comments: ICommentsService }

  private readonly scopes = new WeakMap<object, Map<string, OperationLoaders>>()

  onModuleInit(): void {
    this.services = {
      users: this.usersServiceClient.getService<IUsersService>(USERS_SERVICE),
      posts: this.postsServiceClient.getService<IPostsService>(POSTS_SERVICE),
      comments: this.commentsServiceClient.getService<ICommentsService>(COMMENTS_SERVICE)
    }
  }

  /** The loaders for a field of the operation with this GraphQL context. */
  of(context: object, info: GraphQLResolveInfo): OperationLoaders {
    const { scope, key } = scopeOf(context, info)

    if (!this.scopes.has(scope)) this.scopes.set(scope, new Map())

    const loaders = this.scopes.get(scope)

    if (!loaders.has(key)) loaders.set(key, new OperationLoaders(this.services))

    return loaders.get(key)
  }
}
