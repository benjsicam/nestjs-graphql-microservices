import { Inject, OnModuleInit, UseGuards } from '@nestjs/common'
import { lastValueFrom } from 'rxjs'
import { ClientGrpcProxy } from '@nestjs/microservices'
import { Resolver, Args, Mutation, ID } from '@nestjs/graphql'

import { Metadata } from '@grpc/grpc-js'
import { PinoLogger } from 'nestjs-pino'

import { ICommentsService } from './comments.interface'
import { GqlAuthGuard } from '../auth/gql-auth.guard'
import { CurrentUser } from '../auth/user.decorator'
import { User } from '../users/user.model'

import { Comment, CommentPayload, DeleteCommentPayload } from './comment.model'
import { CreateCommentInput, UpdateCommentInput } from './comment.inputs'
import { PUB_SUB_SERVICE } from '../commons/commons.constants'
import { TracedPubSub } from '../commons/traced-pubsub'
import { COMMENTS_SERVICE_CLIENT, COMMENTS_SERVICE, COMMENT_ADDED } from './comments.constants'
import { USER_METADATA_KEY } from '../grpc/client-options'
import { IPostsService } from '../posts/posts.interface'
import { isVisibleTo, Post } from '../posts/post.model'
import { POSTS_SERVICE, POSTS_SERVICE_CLIENT } from '../posts/posts.constants'
import { ERROR_MESSAGES, ifNotFound, userInputError } from '../graphql/errors'
import { checkLength, LIMITS } from '../graphql/input-limits'

@Resolver()
export class CommentsMutationResolver implements OnModuleInit {
  constructor(
    @Inject(COMMENTS_SERVICE_CLIENT)
    private readonly commentsServiceClient: ClientGrpcProxy,

    @Inject(POSTS_SERVICE_CLIENT)
    private readonly postsServiceClient: ClientGrpcProxy,

    @Inject(PUB_SUB_SERVICE)
    private readonly pubSubService: TracedPubSub,

    private readonly logger: PinoLogger
  ) {
    logger.setContext(CommentsMutationResolver.name)
  }

  private commentsService: ICommentsService

  private postsService: IPostsService

  onModuleInit(): void {
    this.commentsService = this.commentsServiceClient.getService<ICommentsService>(COMMENTS_SERVICE)
    this.postsService = this.postsServiceClient.getService<IPostsService>(POSTS_SERVICE)
  }

  @Mutation(() => CommentPayload)
  @UseGuards(GqlAuthGuard)
  async createComment(@CurrentUser() user: User, @Args('data') data: CreateCommentInput): Promise<CommentPayload> {
    checkLength('text', data.text, LIMITS.COMMENT_MAX_LENGTH, 1)

    // Only on a post the user can see: a draft is its author's alone
    const post: Post | null = await lastValueFrom(this.postsService.findUnique({ id: data.post })).catch(ifNotFound(null))

    if (!post || !isVisibleTo(post, user)) throw userInputError(ERROR_MESSAGES.POST_NOT_FOUND)

    const comment: Comment = await lastValueFrom(
      this.commentsService.create({
        ...data,
        author: user.id,
        postDraft: !post.published,
        postAuthor: post.author
      })
    )

    // The post may have been unpublished, or published, meanwhile: its comments were hidden or shown before this one existed
    await this.recheckVisibility(comment)

    // The comment is saved by then: a failure to announce it is logged, so that a retry does not post it twice
    await this.pubSubService.publish(COMMENT_ADDED, comment).catch((error: unknown) => this.logger.error({ err: error, commentId: comment.id }, 'Failed to announce a new comment'))

    return { comment }
  }

  /**
   * Brings a new comment in line with its post, which may have changed between createComment's look at it and the
   * comment's creation: a post unpublished meanwhile hid its comments before this one existed, and a draft published
   * meanwhile showed them. A comment whose post can no longer be read (deleted, or the posts service failing) is taken
   * back, and so is one that cannot be hidden on a draft, and the request fails, for the client to retry.
   */
  private async recheckVisibility(comment: Comment): Promise<void> {
    const post: Post | null = await lastValueFrom(this.postsService.findUnique({ id: comment.post }))
      .catch(ifNotFound(null))
      .catch(async (error: unknown) => {
        await this.takeBack(comment)

        throw error
      })

    if (!post) {
      await this.takeBack(comment)

      throw userInputError(ERROR_MESSAGES.POST_NOT_FOUND)
    }

    const draft = !post.published

    if ((comment.postDraft === true) === draft) return

    try {
      await lastValueFrom(this.commentsService.setPostVisibility({ post: post.id, draft, author: post.author }))

      comment.postDraft = draft
    } catch (error) {
      // Left hidden on a post published meanwhile, the comment is its post author's alone until the post changes again:
      // logged. Left visible on a draft, it would show the draft to others.
      if (!draft) return this.logger.error({ err: error, commentId: comment.id }, 'Failed to show a new comment on a post published meanwhile')

      await this.takeBack(comment)

      throw error
    }
  }

  /** Deletes a new comment that must not stay (logged if that fails too). */
  private async takeBack(comment: Comment): Promise<void> {
    await lastValueFrom(this.commentsService.deleteMany({ where: JSON.stringify({ id: comment.id }) })).catch((error: unknown) =>
      this.logger.error({ err: error, commentId: comment.id }, 'Failed to take back a new comment')
    )
  }

  @Mutation(() => CommentPayload)
  @UseGuards(GqlAuthGuard)
  async updateComment(@CurrentUser() user: User, @Args('id', { type: () => ID }) id: string, @Args('data') data: UpdateCommentInput): Promise<CommentPayload> {
    checkLength('text', data.text, LIMITS.COMMENT_MAX_LENGTH, 1)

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
