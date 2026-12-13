import { Inject, OnModuleInit } from '@nestjs/common'
import { lastValueFrom } from 'rxjs'
import { ClientGrpcProxy } from '@nestjs/microservices'
import { Resolver, Parent, ResolveField } from '@nestjs/graphql'

import { PinoLogger } from 'nestjs-pino'

import { Comment } from './comment.model'
import { IPostsService } from '../posts/posts.interface'
import { Post } from '../posts/post.model'
import { IUsersService } from '../users/users.interface'
import { User } from '../users/user.model'

@Resolver(() => Comment)
export class CommentsTypeResolver implements OnModuleInit {
  constructor(
    @Inject('PostsServiceClient')
    private readonly postsServiceClient: ClientGrpcProxy,

    @Inject('UsersServiceClient')
    private readonly usersServiceClient: ClientGrpcProxy,

    private readonly logger: PinoLogger
  ) {
    logger.setContext(CommentsTypeResolver.name)
  }

  private postsService: IPostsService

  private usersService: IUsersService

  onModuleInit(): void {
    this.postsService = this.postsServiceClient.getService<IPostsService>('PostsService')
    this.usersService = this.usersServiceClient.getService<IUsersService>('UsersService')
  }

  @ResolveField('author', () => User)
  async getAuthor(@Parent() comment: Comment): Promise<User> {
    return lastValueFrom(
      this.usersService.findUnique({
        id: comment.author
      })
    )
  }

  @ResolveField('post', () => Post)
  async getPost(@Parent() comment: Comment): Promise<Post> {
    return lastValueFrom(
      this.postsService.findUnique({
        id: comment.post
      })
    )
  }
}
