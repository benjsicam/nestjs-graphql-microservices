import { Module } from '@nestjs/common'

import { PostsController } from './posts.controller'
import { PostsService } from './posts.service'
import { POSTS_SERVICE } from './posts.constants'

@Module({
  providers: [{ provide: POSTS_SERVICE, useClass: PostsService }],
  controllers: [PostsController]
})
export class PostsModule {}
