import { Inject, OnModuleInit, UseGuards } from '@nestjs/common'
import { lastValueFrom } from 'rxjs'
import { ClientGrpcProxy } from '@nestjs/microservices'
import { Resolver, Args, Mutation, ID } from '@nestjs/graphql'

import { Metadata } from '@grpc/grpc-js'
import { PinoLogger } from 'nestjs-pino'

import { IPostsService } from './posts.interface'
import { GqlAuthGuard } from '../auth/gql-auth.guard'
import { CurrentUser } from '../auth/user.decorator'
import { User } from '../users/user.model'

import { PostPayload, DeletePostPayload } from './post.model'
import { CreatePostInput, UpdatePostInput } from './post.inputs'
import { PUB_SUB_SERVICE } from '../commons/commons.constants'
import { TracedPubSub } from '../commons/traced-pubsub'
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
    private readonly pubSubService: TracedPubSub,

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
    // author: if that fails, the post stays published, with its comments (shown again if some were hidden by then)
    let unpublishing = false
    let wasPublished = false

    if (data.published === false) {
      const current = await lastValueFrom(this.postsService.findUnique({ id }))

      if (current.author === user.id) {
        unpublishing = true
        wasPublished = current.published === true

        await lastValueFrom(this.commentsService.setPostVisibility({ post: id, draft: true, author: user.id })).catch(async (error: unknown) => {
          if (wasPublished) await this.showCommentsAgain(id, user.id)

          throw error
        })
      }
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
    ).catch(async (error: unknown) => {
      // The post did not change: its comments, hidden for it, are shown again
      if (wasPublished) await this.showCommentsAgain(id, user.id)

      throw error
    })

    // Hidden again once the post is a draft: a comment created meanwhile, by someone who found the post published, is
    // hidden too (createComment checks the post once more after it creates one). A failure is answered as one, so that
    // the client retries: the update is idempotent
    if (unpublishing && !post.published) await lastValueFrom(this.commentsService.setPostVisibility({ post: id, draft: true, author: user.id }))

    // Announced first: a retry after a failure below finds the post published already, and would not announce it. The
    // post is saved by then, so a failure to announce it is logged
    if (wasDraft && post.published) await this.pubSubService.publish(POST_ADDED, post).catch((error: unknown) => this.logger.error({ err: error, postId: id }, 'Failed to announce a published post'))

    // Shown again once it is published. A failure is answered as one, so that the client retries: the update is idempotent
    if (post.published && data.published === true) await lastValueFrom(this.commentsService.setPostVisibility({ post: id, draft: false, author: post.author }))

    return { post }
  }

  /** Shows again the comments of a post that stays published (logged if that fails). */
  private async showCommentsAgain(post: string, author: string): Promise<void> {
    await lastValueFrom(this.commentsService.setPostVisibility({ post, draft: false, author })).catch((error: unknown) =>
      this.logger.error({ err: error, postId: post }, 'Failed to show again the comments of a post that stayed published')
    )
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
