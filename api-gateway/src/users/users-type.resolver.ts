import { Inject, OnModuleInit } from '@nestjs/common'
import { lastValueFrom } from 'rxjs'
import { ClientGrpcProxy } from '@nestjs/microservices'
import { Resolver, Args, Parent, ResolveField } from '@nestjs/graphql'

import { PinoLogger } from 'nestjs-pino'

import { ICommentsService } from '../comments/comments.interface'
import { IPostsService } from '../posts/posts.interface'
import { CommentsConnection, User, PostsConnection, CommentOrderByInput, CommentWhereInput, PostOrderByInput, PostWhereInput } from '../graphql/typings'

import { QueryUtils } from '../utils/query.utils'

@Resolver('User')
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

  @ResolveField('posts')
  async getPosts(
    @Parent() user: User,
    @Args('q') q: string,
    @Args('first') first: number,
    @Args('last') last: number,
    @Args('before') before: string,
    @Args('after') after: string,
    @Args('where') where: PostWhereInput,
    @Args('orderBy') orderBy: PostOrderByInput[]
  ): Promise<PostsConnection> {
    return lastValueFrom(this.postsService.findMany(this.queryUtils.findMany([{ author: user.id }, this.queryUtils.search('title', q), where], orderBy, { first, last, before, after })))
  }

  @ResolveField('comments')
  async getComments(
    @Parent() user: User,
    @Args('q') q: string,
    @Args('first') first: number,
    @Args('last') last: number,
    @Args('before') before: string,
    @Args('after') after: string,
    @Args('where') where: CommentWhereInput,
    @Args('orderBy') orderBy: CommentOrderByInput[]
  ): Promise<CommentsConnection> {
    return lastValueFrom(this.commentsService.findMany(this.queryUtils.findMany([{ author: user.id }, this.queryUtils.search('text', q), where], orderBy, { first, last, before, after })))
  }
}
