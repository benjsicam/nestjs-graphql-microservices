import { Inject, OnModuleInit, UseGuards } from '@nestjs/common'
import { lastValueFrom } from 'rxjs'
import { ClientGrpcProxy } from '@nestjs/microservices'
import { Query, Resolver, Args, ID, Int } from '@nestjs/graphql'

import { IPostsService } from './posts.interface'
import { Post, PostsConnection, isVisibleTo, visibleTo } from './post.model'
import { PostCountArgs, PostsArgs } from './post.args'
import { GqlAuthGuard } from '../auth/gql-auth.guard'
import { GqlOptionalAuthGuard } from '../auth/gql-optional-auth.guard'
import { notFoundError } from '../graphql/errors'
import { CurrentUser } from '../auth/user.decorator'
import { User } from '../users/user.model'

import { QueryUtils } from '../utils/query.utils'
import { POSTS_SERVICE_CLIENT, POSTS_SERVICE } from './posts.constants'

@Resolver(() => Post)
export class PostsQueryResolver implements OnModuleInit {
  constructor(
    @Inject(POSTS_SERVICE_CLIENT)
    private readonly postsServiceClient: ClientGrpcProxy,

    private readonly queryUtils: QueryUtils
  ) {}

  private postsService: IPostsService

  onModuleInit(): void {
    this.postsService = this.postsServiceClient.getService<IPostsService>(POSTS_SERVICE)
  }

  /** Published posts, and the signed-in user's own drafts: sign-in is optional. */
  @Query(() => PostsConnection, { name: 'posts', nullable: true })
  @UseGuards(GqlOptionalAuthGuard)
  async getPosts(@CurrentUser() viewer: User | undefined, @Args() { q, first, last, before, after, where, orderBy }: PostsArgs): Promise<PostsConnection> {
    return lastValueFrom(this.postsService.findMany(this.queryUtils.findMany([visibleTo(viewer), this.queryUtils.search('title', q), where], orderBy, { first, last, before, after })))
  }

  /** A published post, or a draft of the signed-in user: anyone else's draft is NOT_FOUND, as if it did not exist. */
  @Query(() => Post, { name: 'post' })
  @UseGuards(GqlOptionalAuthGuard)
  async getPost(@CurrentUser() viewer: User | undefined, @Args('id', { type: () => ID }) id: string): Promise<Post> {
    const post = await lastValueFrom(this.postsService.findUnique({ id }))

    if (!isVisibleTo(post, viewer)) throw notFoundError()

    return post
  }

  @Query(() => Int, { name: 'postCount' })
  @UseGuards(GqlOptionalAuthGuard)
  async getPostCount(@CurrentUser() viewer: User | undefined, @Args() { q, where }: PostCountArgs): Promise<number> {
    const { count } = await lastValueFrom(this.postsService.count({ where: this.queryUtils.where(visibleTo(viewer), this.queryUtils.search('title', q), where) }))

    return count
  }

  @Query(() => PostsConnection, { name: 'myPosts', nullable: true })
  @UseGuards(GqlAuthGuard)
  async getMyPosts(@CurrentUser() user: User, @Args() { q, first, last, before, after, where, orderBy }: PostsArgs): Promise<PostsConnection> {
    return lastValueFrom(this.postsService.findMany(this.queryUtils.findMany([{ author: user.id }, this.queryUtils.search('title', q), where], orderBy, { first, last, before, after })))
  }
}
