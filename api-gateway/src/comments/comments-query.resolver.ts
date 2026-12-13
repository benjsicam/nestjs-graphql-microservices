import { Inject, OnModuleInit } from '@nestjs/common'
import { lastValueFrom } from 'rxjs'
import { ClientGrpcProxy } from '@nestjs/microservices'
import { Query, Resolver, Args, Int } from '@nestjs/graphql'

import { PinoLogger } from 'nestjs-pino'

import { ICommentsService } from './comments.interface'
import { Comment, CommentsConnection } from './comment.model'
import { CommentCountArgs, CommentsArgs } from './comment.args'

import { QueryUtils } from '../utils/query.utils'

@Resolver(() => Comment)
export class CommentsQueryResolver implements OnModuleInit {
  constructor(
    @Inject('CommentsServiceClient')
    private readonly commentsServiceClient: ClientGrpcProxy,

    private readonly queryUtils: QueryUtils,

    private readonly logger: PinoLogger
  ) {
    logger.setContext(CommentsQueryResolver.name)
  }

  private commentsService: ICommentsService

  onModuleInit(): void {
    this.commentsService = this.commentsServiceClient.getService<ICommentsService>('CommentsService')
  }

  @Query(() => CommentsConnection, { name: 'comments', nullable: true })
  async getComments(@Args() { q, first, last, before, after, where, orderBy }: CommentsArgs): Promise<CommentsConnection> {
    return lastValueFrom(this.commentsService.findMany(this.queryUtils.findMany([this.queryUtils.search('text', q), where], orderBy, { first, last, before, after })))
  }

  @Query(() => Int, { name: 'commentCount' })
  async getCommentCount(@Args() { q, where }: CommentCountArgs): Promise<number> {
    const { count } = await lastValueFrom(this.commentsService.count({ where: this.queryUtils.where(this.queryUtils.search('text', q), where) }))

    return count
  }
}
