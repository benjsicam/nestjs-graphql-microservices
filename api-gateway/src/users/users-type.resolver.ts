import { Inject, OnModuleInit } from '@nestjs/common'
import { lastValueFrom } from 'rxjs'
import { ClientGrpcProxy } from '@nestjs/microservices'
import { Resolver, Args, Parent, ResolveField } from '@nestjs/graphql'

import { PinoLogger } from 'nestjs-pino'

import { User } from './user.model'
import { ICommentsService } from '../comments/comments.interface'
import { CommentsConnection } from '../comments/comment.model'
import { CommentsArgs } from '../comments/comment.args'
import { IPostsService } from '../posts/posts.interface'
import { PostsConnection } from '../posts/post.model'
import { PostsArgs } from '../posts/post.args'

import { QueryUtils } from '../utils/query.utils'

@Resolver(() => User)
export class UsersTypeResolver implements OnModuleInit {
  constructor(
    @Inject('CommentsServiceClient')
    private readonly commentsServiceClient: ClientGrpcProxy,

    @Inject('PostsServiceClient')
    private readonly postsServiceClient: ClientGrpcProxy,

    private readonly queryUtils: QueryUtils,

    private readonly logger: PinoLogger
  ) {
    logger.setContext(UsersTypeResolver.name)
  }

  private commentsService: ICommentsService

  private postsService: IPostsService

  onModuleInit(): void {
    this.commentsService = this.commentsServiceClient.getService<ICommentsService>('CommentsService')
    this.postsService = this.postsServiceClient.getService<IPostsService>('PostsService')
  }

  @ResolveField('posts', () => PostsConnection, { nullable: true })
  async getPosts(@Parent() user: User, @Args() { q, first, last, before, after, where, orderBy }: PostsArgs): Promise<PostsConnection> {
    return lastValueFrom(this.postsService.findMany(this.queryUtils.findMany([{ author: user.id }, this.queryUtils.search('title', q), where], orderBy, { first, last, before, after })))
  }

  @ResolveField('comments', () => CommentsConnection, { nullable: true })
  async getComments(@Parent() user: User, @Args() { q, first, last, before, after, where, orderBy }: CommentsArgs): Promise<CommentsConnection> {
    return lastValueFrom(this.commentsService.findMany(this.queryUtils.findMany([{ author: user.id }, this.queryUtils.search('text', q), where], orderBy, { first, last, before, after })))
  }
}
