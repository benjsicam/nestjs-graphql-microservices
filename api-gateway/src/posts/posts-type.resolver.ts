import { Inject, OnModuleInit } from '@nestjs/common'
import { lastValueFrom } from 'rxjs'
import { ClientGrpcProxy } from '@nestjs/microservices'
import { Resolver, Args, Parent, ResolveField } from '@nestjs/graphql'

import { PinoLogger } from 'nestjs-pino'

import { ICommentsService } from '../comments/comments.interface'
import { IUsersService } from '../users/users.interface'
import { CommentsConnection, Post, User, CommentOrderByInput, CommentWhereInput } from '../graphql/typings'

import { QueryUtils } from '../utils/query.utils'
import { PostDto } from './post.dto'

@Resolver('Post')
export class PostsTypeResolver implements OnModuleInit {
  constructor(
    @Inject('CommentsServiceClient')
    private readonly commentsServiceClient: ClientGrpcProxy,

    @Inject('UsersServiceClient')
    private readonly usersServiceClient: ClientGrpcProxy,

    private readonly queryUtils: QueryUtils,

    private readonly logger: PinoLogger
  ) {
    logger.setContext(PostsTypeResolver.name)
  }

  private commentsService: ICommentsService

  private usersService: IUsersService

  onModuleInit(): void {
    this.commentsService = this.commentsServiceClient.getService<ICommentsService>('CommentsService')
    this.usersService = this.usersServiceClient.getService<IUsersService>('UsersService')
  }

  @ResolveField('author')
  async getAuthor(@Parent() post: PostDto): Promise<User> {
    return lastValueFrom(
      this.usersService.findUnique({
        id: post.author
      })
    )
  }

  @ResolveField('comments')
  async getComments(
    @Parent() post: Post,
    @Args('q') q: string,
    @Args('first') first: number,
    @Args('last') last: number,
    @Args('before') before: string,
    @Args('after') after: string,
    @Args('where') where: CommentWhereInput,
    @Args('orderBy') orderBy: CommentOrderByInput[]
  ): Promise<CommentsConnection> {
    return lastValueFrom(this.commentsService.findMany(this.queryUtils.findMany([{ post: post.id }, this.queryUtils.search('text', q), where], orderBy, { first, last, before, after })))
  }
}
