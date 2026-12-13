import { Inject, OnModuleInit } from '@nestjs/common'
import { lastValueFrom } from 'rxjs'
import { ClientGrpcProxy } from '@nestjs/microservices'
import { Query, Resolver, Args } from '@nestjs/graphql'

import { PinoLogger } from 'nestjs-pino'

import { ICommentsService } from './comments.interface'
import { CommentsConnection, CommentOrderByInput, CommentWhereInput } from '../graphql/typings'

import { QueryUtils } from '../utils/query.utils'

@Resolver()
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

  @Query('comments')
  async getComments(
    @Args('q') q: string,
    @Args('first') first: number,
    @Args('last') last: number,
    @Args('before') before: string,
    @Args('after') after: string,
    @Args('where') where: CommentWhereInput,
    @Args('orderBy') orderBy: CommentOrderByInput[]
  ): Promise<CommentsConnection> {
    return lastValueFrom(this.commentsService.findMany(this.queryUtils.findMany([this.queryUtils.search('text', q), where], orderBy, { first, last, before, after })))
  }

  @Query('commentCount')
  async getCommentCount(@Args('q') q: string, @Args('where') where: CommentWhereInput): Promise<number> {
    const { count } = await lastValueFrom(this.commentsService.count({ where: this.queryUtils.where(this.queryUtils.search('text', q), where) }))

    return count
  }
}
