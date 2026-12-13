import { Inject, OnModuleInit } from '@nestjs/common'
import { lastValueFrom } from 'rxjs'
import { ClientGrpcProxy } from '@nestjs/microservices'
import { Resolver, Args, Parent, ResolveField } from '@nestjs/graphql'

import { PinoLogger } from 'nestjs-pino'

import { Post } from './post.model'
import { ICommentsService } from '../comments/comments.interface'
import { CommentsConnection } from '../comments/comment.model'
import { CommentsArgs } from '../comments/comment.args'
import { IUsersService } from '../users/users.interface'
import { User } from '../users/user.model'

import { QueryUtils } from '../utils/query.utils'

@Resolver(() => Post)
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

  @ResolveField('author', () => User)
  async getAuthor(@Parent() post: Post): Promise<User> {
    return lastValueFrom(
      this.usersService.findUnique({
        id: post.author
      })
    )
  }

  @ResolveField('comments', () => CommentsConnection, { nullable: true })
  async getComments(@Parent() post: Post, @Args() { q, first, last, before, after, where, orderBy }: CommentsArgs): Promise<CommentsConnection> {
    return lastValueFrom(this.commentsService.findMany(this.queryUtils.findMany([{ post: post.id }, this.queryUtils.search('text', q), where], orderBy, { first, last, before, after })))
  }
}
