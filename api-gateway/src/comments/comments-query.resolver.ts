import { Inject, OnModuleInit, UseGuards } from '@nestjs/common'
import { lastValueFrom } from 'rxjs'
import { ClientGrpcProxy } from '@nestjs/microservices'
import { Query, Resolver, Args, Int } from '@nestjs/graphql'

import { ICommentsService } from './comments.interface'
import { Comment, CommentsConnection } from './comment.model'
import { CommentCountArgs, CommentsArgs } from './comment.args'

import { QueryUtils } from '../utils/query.utils'
import { COMMENTS_SERVICE_CLIENT, COMMENTS_SERVICE } from './comments.constants'
import { commentsVisibleTo } from './comment-visibility'
import { GqlOptionalAuthGuard } from '../auth/gql-optional-auth.guard'
import { CurrentUser } from '../auth/user.decorator'
import { User } from '../users/user.model'

@Resolver(() => Comment)
export class CommentsQueryResolver implements OnModuleInit {
  constructor(
    @Inject(COMMENTS_SERVICE_CLIENT)
    private readonly commentsServiceClient: ClientGrpcProxy,

    private readonly queryUtils: QueryUtils
  ) {}

  private commentsService: ICommentsService

  onModuleInit(): void {
    this.commentsService = this.commentsServiceClient.getService<ICommentsService>(COMMENTS_SERVICE)
  }

  /** The comments on published posts, and on the signed-in user's own drafts: sign-in is optional. */
  @Query(() => CommentsConnection, { name: 'comments', nullable: true })
  @UseGuards(GqlOptionalAuthGuard)
  async getComments(@CurrentUser() viewer: User | undefined, @Args() { q, first, last, before, after, where, orderBy }: CommentsArgs): Promise<CommentsConnection> {
    return lastValueFrom(this.commentsService.findMany(this.queryUtils.findMany([commentsVisibleTo(viewer), this.queryUtils.search('text', q), where], orderBy, { first, last, before, after })))
  }

  @Query(() => Int, { name: 'commentCount' })
  @UseGuards(GqlOptionalAuthGuard)
  async getCommentCount(@CurrentUser() viewer: User | undefined, @Args() { q, where }: CommentCountArgs): Promise<number> {
    const { count } = await lastValueFrom(this.commentsService.count({ where: this.queryUtils.where(commentsVisibleTo(viewer), this.queryUtils.search('text', q), where) }))

    return count
  }
}
