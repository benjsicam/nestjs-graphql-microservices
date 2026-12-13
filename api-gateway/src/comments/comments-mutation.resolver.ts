import { Inject, OnModuleInit, UseGuards } from '@nestjs/common'
import { lastValueFrom } from 'rxjs'
import { ClientGrpcProxy } from '@nestjs/microservices'
import { Resolver, Args, Mutation, ID } from '@nestjs/graphql'

import { Metadata } from '@grpc/grpc-js'
import { PubSub } from 'graphql-subscriptions'

import { ICommentsService } from './comments.interface'
import { GqlAuthGuard } from '../auth/gql-auth.guard'
import { CurrentUser } from '../auth/user.decorator'
import { User } from '../users/user.model'

import { Comment, CommentPayload, DeleteCommentPayload } from './comment.model'
import { CreateCommentInput, UpdateCommentInput } from './comment.inputs'
import { PUB_SUB_SERVICE } from '../commons/commons.constants'
import { COMMENTS_SERVICE_CLIENT, COMMENTS_SERVICE, COMMENT_ADDED } from './comments.constants'
import { USER_METADATA_KEY } from '../grpc/client-options'

@Resolver()
export class CommentsMutationResolver implements OnModuleInit {
  constructor(
    @Inject(COMMENTS_SERVICE_CLIENT)
    private readonly commentsServiceClient: ClientGrpcProxy,

    @Inject(PUB_SUB_SERVICE)
    private readonly pubSubService: PubSub
  ) {}

  private commentsService: ICommentsService

  onModuleInit(): void {
    this.commentsService = this.commentsServiceClient.getService<ICommentsService>(COMMENTS_SERVICE)
  }

  @Mutation(() => CommentPayload)
  @UseGuards(GqlAuthGuard)
  async createComment(@CurrentUser() user: User, @Args('data') data: CreateCommentInput): Promise<CommentPayload> {
    const comment: Comment = await lastValueFrom(
      this.commentsService.create({
        ...data,
        author: user.id
      })
    )

    this.pubSubService.publish(COMMENT_ADDED, comment)

    return { comment }
  }

  @Mutation(() => CommentPayload)
  @UseGuards(GqlAuthGuard)
  async updateComment(@CurrentUser() user: User, @Args('id', { type: () => ID }) id: string, @Args('data') data: UpdateCommentInput): Promise<CommentPayload> {
    const metadata: Metadata = new Metadata()

    metadata.add(USER_METADATA_KEY, user.id)

    const comment: Comment = await lastValueFrom(
      this.commentsService.update(
        {
          id,
          data: {
            ...data
          }
        },
        metadata
      )
    )

    return { comment }
  }

  @Mutation(() => DeleteCommentPayload)
  @UseGuards(GqlAuthGuard)
  async deleteComment(@CurrentUser() user: User, @Args('id', { type: () => ID }) id: string): Promise<DeleteCommentPayload> {
    return lastValueFrom(
      this.commentsService.deleteMany({
        where: JSON.stringify({ id, author: user.id })
      })
    )
  }
}
