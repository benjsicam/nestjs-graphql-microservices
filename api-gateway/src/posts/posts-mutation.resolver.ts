import { Inject, OnModuleInit, UseGuards } from '@nestjs/common'
import { lastValueFrom } from 'rxjs'
import { ClientGrpcProxy } from '@nestjs/microservices'
import { Resolver, Args, Mutation, ID } from '@nestjs/graphql'

import { Metadata } from '@grpc/grpc-js'
import { PubSub } from 'graphql-subscriptions'
import { PinoLogger } from 'nestjs-pino'

import { IPostsService } from './posts.interface'
import { GqlAuthGuard } from '../auth/gql-auth.guard'
import { CurrentUser } from '../auth/user.decorator'
import { User } from '../users/user.model'

import { PostPayload, DeletePostPayload } from './post.model'
import { CreatePostInput, UpdatePostInput } from './post.inputs'
import { PUB_SUB_SERVICE } from '../commons/commons.constants'
import { POSTS_SERVICE_CLIENT, POSTS_SERVICE, POST_ADDED } from './posts.constants'
import { USER_METADATA_KEY } from '../grpc/client-options'
import { ICommentsService } from '../comments/comments.interface'
import { COMMENTS_SERVICE, COMMENTS_SERVICE_CLIENT } from '../comments/comments.constants'
import { checkLength, LIMITS } from '../graphql/input-limits'

@Resolver()
export class PostsMutationResolver implements OnModuleInit {
  constructor(
    @Inject(POSTS_SERVICE_CLIENT)
    private readonly postsServiceClient: ClientGrpcProxy,

    @Inject(COMMENTS_SERVICE_CLIENT)
    private readonly commentsServiceClient: ClientGrpcProxy,

    @Inject(PUB_SUB_SERVICE)
    private readonly pubSubService: PubSub,

    private readonly logger: PinoLogger
  ) {
    logger.setContext(PostsMutationResolver.name)
  }

  private postsService: IPostsService

  private commentsService: ICommentsService

  onModuleInit(): void {
    this.postsService = this.postsServiceClient.getService<IPostsService>(POSTS_SERVICE)
    this.commentsService = this.commentsServiceClient.getService<ICommentsService>(COMMENTS_SERVICE)
  }

  /** Refuses a title or body outside the limits that every implementation of this API shares. */
  private checkPost({ title, body }: { title?: string | null; body?: string | null }): void {
    checkLength('title', title, LIMITS.TITLE_MAX_LENGTH, 1)
    checkLength('body', body, LIMITS.BODY_MAX_LENGTH)
  }

  @Mutation(() => PostPayload)
  @UseGuards(GqlAuthGuard)
  async createPost(@CurrentUser() user: User, @Args('data') data: CreatePostInput): Promise<PostPayload> {
    this.checkPost(data)

    const post = await lastValueFrom(
      this.postsService.create({
        ...data,
        author: user.id
      })
    )

    // postAdded is open to everyone, so a draft must never reach it
    if (post.published) await this.pubSubService.publish(POST_ADDED, post)

    return { post }
  }

  @Mutation(() => PostPayload)
  @UseGuards(GqlAuthGuard)
  async updatePost(@CurrentUser() user: User, @Args('id', { type: () => ID }) id: string, @Args('data') data: UpdatePostInput): Promise<PostPayload> {
    const metadata: Metadata = new Metadata()

    this.checkPost(data)

    metadata.add(USER_METADATA_KEY, user.id)

    // A draft that this update publishes is announced then, as createPost announces a post created published
    const wasDraft = data.published === true && (await this.isDraft(id))

    // The comments of a post that becomes a draft are hidden before it changes, and only when the caller is its
    // author: if that fails, the post stays published, with its comments
    if (data.published === false) {
      const current = await lastValueFrom(this.postsService.findUnique({ id }))

      if (current.author === user.id) await lastValueFrom(this.commentsService.setPostVisibility({ post: id, draft: true, author: user.id }))
    }

    const post = await lastValueFrom(
      this.postsService.update(
        {
          id,
          data: {
            ...data
          }
        },
        metadata
      )
    )

    // Shown again once it is published. A failure is answered as one, so that the client retries: the update is idempotent
    if (post.published && data.published === true) await lastValueFrom(this.commentsService.setPostVisibility({ post: id, draft: false, author: post.author }))

    if (wasDraft && post.published) await this.pubSubService.publish(POST_ADDED, post)

    return { post }
  }

  private async isDraft(id: string): Promise<boolean> {
    const { count } = await lastValueFrom(this.postsService.count({ where: JSON.stringify({ id, published: false }) }))

    return count > 0
  }

  @Mutation(() => DeletePostPayload)
  @UseGuards(GqlAuthGuard)
  async deletePost(@CurrentUser() user: User, @Args('id', { type: () => ID }) id: string): Promise<DeletePostPayload> {
    const deleted = await lastValueFrom(
      this.postsService.deleteMany({
        where: JSON.stringify({ id, author: user.id })
      })
    )

    // Its comments go with it. The post is gone by then: a failure here is logged, not answered as one that the client
    // would retry, finding no post
    if (deleted.count > 0) {
      await lastValueFrom(this.commentsService.deleteMany({ where: JSON.stringify({ post: id }) })).catch((error: unknown) =>
        this.logger.error({ err: error, postId: id }, 'Failed to delete the comments of a deleted post')
      )
    }

    return deleted
  }
}
