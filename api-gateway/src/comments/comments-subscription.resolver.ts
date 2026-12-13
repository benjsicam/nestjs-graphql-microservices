import { Inject } from '@nestjs/common'
import { Args, ID, Resolver, Subscription } from '@nestjs/graphql'

import { PinoLogger } from 'nestjs-pino'
import { PubSub } from 'graphql-subscriptions'

import { Comment } from './comment.model'

@Resolver(() => Comment)
export class CommentsSubscriptionResolver {
  constructor(
    @Inject('PubSubService')
    private readonly pubSubService: PubSub,

    private readonly logger: PinoLogger
  ) {
    logger.setContext(CommentsSubscriptionResolver.name)
  }

  // `post` is only declared here: the filter reads it from the subscription's variables
  @Subscription(() => Comment, {
    resolve: (value: Comment) => value,
    filter: (payload: Comment, variables: Record<string, any>) => payload.post === variables.post
  })
  commentAdded(@Args('post', { type: () => ID }) post: string): AsyncIterableIterator<unknown> {
    return this.pubSubService.asyncIterableIterator('commentAdded')
  }
}
