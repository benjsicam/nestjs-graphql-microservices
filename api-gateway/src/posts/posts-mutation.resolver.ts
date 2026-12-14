import { Inject, OnModuleInit, UseGuards } from '@nestjs/common'
import { lastValueFrom } from 'rxjs'
import { ClientGrpcProxy } from '@nestjs/microservices'
import { Resolver, Args, Mutation, ID } from '@nestjs/graphql'

import { Metadata } from '@grpc/grpc-js'
import { PubSub } from 'graphql-subscriptions'

import { IPostsService } from './posts.interface'
import { GqlAuthGuard } from '../auth/gql-auth.guard'
import { CurrentUser } from '../auth/user.decorator'
import { User } from '../users/user.model'

import { PostPayload, DeletePostPayload } from './post.model'
import { CreatePostInput, UpdatePostInput } from './post.inputs'
import { PUB_SUB_SERVICE } from '../commons/commons.constants'
import { POSTS_SERVICE_CLIENT, POSTS_SERVICE, POST_ADDED } from './posts.constants'
import { USER_METADATA_KEY } from '../grpc/client-options'

@Resolver()
export class PostsMutationResolver implements OnModuleInit {
  constructor(
    @Inject(POSTS_SERVICE_CLIENT)
    private readonly postsServiceClient: ClientGrpcProxy,

    @Inject(PUB_SUB_SERVICE)
    private readonly pubSubService: PubSub
  ) {}

  private postsService: IPostsService

  onModuleInit(): void {
    this.postsService = this.postsServiceClient.getService<IPostsService>(POSTS_SERVICE)
  }

  @Mutation(() => PostPayload)
  @UseGuards(GqlAuthGuard)
  async createPost(@CurrentUser() user: User, @Args('data') data: CreatePostInput): Promise<PostPayload> {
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

    metadata.add(USER_METADATA_KEY, user.id)

    // A draft that this update publishes is announced then, as createPost announces a post created published
    const wasDraft = data.published === true && (await this.isDraft(id))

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
    return lastValueFrom(
      this.postsService.deleteMany({
        where: JSON.stringify({ id, author: user.id })
      })
    )
  }
}
