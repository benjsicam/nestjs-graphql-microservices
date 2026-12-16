import { Inject } from '@nestjs/common'
import { Args, ID, Resolver, Subscription } from '@nestjs/graphql'

import { PubSub } from 'graphql-subscriptions'

import { Comment } from './comment.model'
import { PUB_SUB_SERVICE } from '../commons/commons.constants'
import { COMMENT_ADDED } from './comments.constants'

@Resolver(() => Comment)
export class CommentsSubscriptionResolver {
  constructor(
    @Inject(PUB_SUB_SERVICE)
    private readonly pubSubService: PubSub
  ) {}

  // `post` is only declared here: the filter reads it from the subscription's variables
  @Subscription(() => Comment, {
    resolve: (value: Comment) => value,
    // Open to everyone: a comment on a draft is its author's alone
    filter: (payload: Comment, variables: Record<string, any>) => payload.post === variables.post && payload.postDraft !== true
  })
  commentAdded(@Args('post', { type: () => ID }) post: string): AsyncIterableIterator<unknown> {
    return this.pubSubService.asyncIterableIterator(COMMENT_ADDED)
  }
}
