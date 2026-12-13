import { Inject, OnModuleInit, UseGuards } from '@nestjs/common'
import { lastValueFrom } from 'rxjs'
import { ClientGrpcProxy } from '@nestjs/microservices'
import { Resolver, Args, Mutation, ID } from '@nestjs/graphql'

import { Metadata } from '@grpc/grpc-js'
import { PinoLogger } from 'nestjs-pino'
import { PubSub } from 'graphql-subscriptions'

import { ICommentsService } from './comments.interface'
import { GqlAuthGuard } from '../auth/gql-auth.guard'
import { CurrentUser } from '../auth/user.decorator'
import { User } from '../users/user.model'

import { Comment, CommentPayload, DeleteCommentPayload } from './comment.model'
import { CreateCommentInput, UpdateCommentInput } from './comment.inputs'

@Resolver()
export class CommentsMutationResolver implements OnModuleInit {
  constructor(
    @Inject('CommentsServiceClient')
    private readonly commentsServiceClient: ClientGrpcProxy,

    @Inject('PubSubService')
    private readonly pubSubService: PubSub,

    private readonly logger: PinoLogger
  ) {
    logger.setContext(CommentsMutationResolver.name)
  }

  private commentsService: ICommentsService

  onModuleInit(): void {
    this.commentsService = this.commentsServiceClient.getService<ICommentsService>('CommentsService')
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

    this.pubSubService.publish('commentAdded', comment)

    return { comment }
  }

  @Mutation(() => CommentPayload)
  @UseGuards(GqlAuthGuard)
  async updateComment(@CurrentUser() user: User, @Args('id', { type: () => ID }) id: string, @Args('data') data: UpdateCommentInput): Promise<CommentPayload> {
    const metadata: Metadata = new Metadata()

    metadata.add('user', user.id)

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
