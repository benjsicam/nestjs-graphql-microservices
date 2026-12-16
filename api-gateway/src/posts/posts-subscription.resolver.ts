import { Inject } from '@nestjs/common'
import { Resolver, Subscription } from '@nestjs/graphql'

import { Post } from './post.model'
import { PUB_SUB_SERVICE } from '../commons/commons.constants'
import { TracedPubSub } from '../commons/traced-pubsub'
import { POST_ADDED } from './posts.constants'

@Resolver(() => Post)
export class PostsSubscriptionResolver {
  constructor(
    @Inject(PUB_SUB_SERVICE)
    private readonly pubSubService: TracedPubSub
  ) {}

  @Subscription(() => Post, {
    resolve: (value: Post) => value
  })
  postAdded(): AsyncIterableIterator<Post> {
    return this.pubSubService.subscribe<Post>(POST_ADDED)
  }
}
