import { Inject } from '@nestjs/common'
import { Args, ID, Resolver, Subscription } from '@nestjs/graphql'

import { Comment } from './comment.model'
import { PUB_SUB_SERVICE } from '../commons/commons.constants'
import { TracedPubSub } from '../commons/traced-pubsub'
import { COMMENT_ADDED } from './comments.constants'

@Resolver(() => Comment)
export class CommentsSubscriptionResolver {
  constructor(
    @Inject(PUB_SUB_SERVICE)
    private readonly pubSubService: TracedPubSub
  ) {}

  @Subscription(() => Comment, {
    resolve: (value: Comment) => value
  })
  commentAdded(@Args('post', { type: () => ID }) post: string): AsyncIterableIterator<Comment> {
    // Open to everyone: a comment on a draft is its author's alone. Filtered here, so that the event's span shows it
    return this.pubSubService.subscribe<Comment>(COMMENT_ADDED, (comment) => comment.post === post && comment.postDraft !== true)
  }
}
