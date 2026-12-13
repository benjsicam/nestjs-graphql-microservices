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
import { PUB_SUB_SERVICE } from '../commons/commons.module'

@Resolver()
export class PostsMutationResolver implements OnModuleInit {
  constructor(
    @Inject('PostsServiceClient')
    private readonly postsServiceClient: ClientGrpcProxy,

    @Inject(PUB_SUB_SERVICE)
    private readonly pubSubService: PubSub
  ) {}

  private postsService: IPostsService

  onModuleInit(): void {
    this.postsService = this.postsServiceClient.getService<IPostsService>('PostsService')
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

    this.pubSubService.publish('postAdded', post)

    return { post }
  }

  @Mutation(() => PostPayload)
  @UseGuards(GqlAuthGuard)
  async updatePost(@CurrentUser() user: User, @Args('id', { type: () => ID }) id: string, @Args('data') data: UpdatePostInput): Promise<PostPayload> {
    const metadata: Metadata = new Metadata()

    metadata.add('user', user.id)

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

    return { post }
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
