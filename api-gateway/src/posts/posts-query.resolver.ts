import { Inject, OnModuleInit, UseGuards } from '@nestjs/common'
import { lastValueFrom } from 'rxjs'
import { ClientGrpcProxy } from '@nestjs/microservices'
import { Query, Resolver, Args, ID, Int } from '@nestjs/graphql'

import { PinoLogger } from 'nestjs-pino'

import { IPostsService } from './posts.interface'
import { Post, PostsConnection } from './post.model'
import { PostCountArgs, PostsArgs } from './post.args'
import { GqlAuthGuard } from '../auth/gql-auth.guard'
import { CurrentUser } from '../auth/user.decorator'
import { User } from '../users/user.model'

import { QueryUtils } from '../utils/query.utils'

@Resolver(() => Post)
export class PostsQueryResolver implements OnModuleInit {
  constructor(
    @Inject('PostsServiceClient')
    private readonly postsServiceClient: ClientGrpcProxy,

    private readonly queryUtils: QueryUtils,

    private readonly logger: PinoLogger
  ) {
    logger.setContext(PostsQueryResolver.name)
  }

  private postsService: IPostsService

  onModuleInit(): void {
    this.postsService = this.postsServiceClient.getService<IPostsService>('PostsService')
  }

  @Query(() => PostsConnection, { name: 'posts', nullable: true })
  async getPosts(@Args() { q, first, last, before, after, where, orderBy }: PostsArgs): Promise<PostsConnection> {
    return lastValueFrom(this.postsService.findMany(this.queryUtils.findMany([this.queryUtils.search('title', q), where], orderBy, { first, last, before, after })))
  }

  @Query(() => Post, { name: 'post' })
  async getPost(@Args('id', { type: () => ID }) id: string): Promise<Post> {
    return lastValueFrom(this.postsService.findUnique({ id }))
  }

  @Query(() => Int, { name: 'postCount' })
  async getPostCount(@Args() { q, where }: PostCountArgs): Promise<number> {
    const { count } = await lastValueFrom(this.postsService.count({ where: this.queryUtils.where(this.queryUtils.search('title', q), where) }))

    return count
  }

  @Query(() => PostsConnection, { name: 'myPosts', nullable: true })
  @UseGuards(GqlAuthGuard)
  async getMyPosts(@CurrentUser() user: User, @Args() { q, first, last, before, after, where, orderBy }: PostsArgs): Promise<PostsConnection> {
    return lastValueFrom(this.postsService.findMany(this.queryUtils.findMany([{ author: user.id }, this.queryUtils.search('title', q), where], orderBy, { first, last, before, after })))
  }
}
