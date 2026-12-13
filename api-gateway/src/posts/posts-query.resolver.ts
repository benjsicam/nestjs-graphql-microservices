import { Inject, OnModuleInit, UseGuards } from '@nestjs/common'
import { lastValueFrom } from 'rxjs'
import { ClientGrpcProxy } from '@nestjs/microservices'
import { Query, Resolver, Args, Context } from '@nestjs/graphql'

import { PinoLogger } from 'nestjs-pino'

import { IPostsService } from './posts.interface'
import { GqlAuthGuard } from '../auth/gql-auth.guard'
import { Post, PostsConnection, PostOrderByInput, PostWhereInput } from '../graphql/typings'

import { QueryUtils } from '../utils/query.utils'

@Resolver()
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

  @Query('posts')
  async getPosts(
    @Args('q') q: string,
    @Args('first') first: number,
    @Args('last') last: number,
    @Args('before') before: string,
    @Args('after') after: string,
    @Args('where') where: PostWhereInput,
    @Args('orderBy') orderBy: PostOrderByInput[]
  ): Promise<PostsConnection> {
    return lastValueFrom(this.postsService.findMany(this.queryUtils.findMany([this.queryUtils.search('title', q), where], orderBy, { first, last, before, after })))
  }

  @Query('post')
  async getPost(@Args('id') id: string): Promise<Post> {
    return lastValueFrom(this.postsService.findUnique({ id }))
  }

  @Query('postCount')
  async getPostCount(@Args('q') q: string, @Args('where') where: PostWhereInput): Promise<number> {
    const { count } = await lastValueFrom(this.postsService.count({ where: this.queryUtils.where(this.queryUtils.search('title', q), where) }))

    return count
  }

  @Query('myPosts')
  @UseGuards(GqlAuthGuard)
  async getMyPosts(
    @Context() context,
    @Args('q') q: string,
    @Args('first') first: number,
    @Args('last') last: number,
    @Args('before') before: string,
    @Args('after') after: string,
    @Args('where') where: PostWhereInput,
    @Args('orderBy') orderBy: PostOrderByInput[]
  ): Promise<PostsConnection> {
    return lastValueFrom(this.postsService.findMany(this.queryUtils.findMany([{ author: context.req.user.id }, this.queryUtils.search('title', q), where], orderBy, { first, last, before, after })))
  }
}
