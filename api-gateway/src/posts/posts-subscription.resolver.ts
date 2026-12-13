import { Inject } from '@nestjs/common'
import { Resolver, Subscription } from '@nestjs/graphql'

import { PinoLogger } from 'nestjs-pino'
import { PubSub } from 'graphql-subscriptions'

import { Post } from './post.model'

@Resolver(() => Post)
export class PostsSubscriptionResolver {
  constructor(
    @Inject('PubSubService')
    private readonly pubSubService: PubSub,

    private readonly logger: PinoLogger
  ) {
    logger.setContext(PostsSubscriptionResolver.name)
  }

  @Subscription(() => Post, {
    resolve: (value: Post) => value
  })
  postAdded(): AsyncIterableIterator<unknown> {
    return this.pubSubService.asyncIterableIterator('postAdded')
  }
}
