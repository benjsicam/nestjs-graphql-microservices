import { Inject } from '@nestjs/common'
import { Resolver, Subscription } from '@nestjs/graphql'

import { PubSub } from 'graphql-subscriptions'

import { Post } from './post.model'
import { PUB_SUB_SERVICE } from '../commons/commons.constants'
import { POST_ADDED } from './posts.constants'

@Resolver(() => Post)
export class PostsSubscriptionResolver {
  constructor(
    @Inject(PUB_SUB_SERVICE)
    private readonly pubSubService: PubSub
  ) {}

  @Subscription(() => Post, {
    resolve: (value: Post) => value
  })
  postAdded(): AsyncIterableIterator<unknown> {
    return this.pubSubService.asyncIterableIterator(POST_ADDED)
  }
}
