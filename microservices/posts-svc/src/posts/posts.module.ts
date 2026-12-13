import { Module } from '@nestjs/common'

import { PostsController } from './posts.controller'
import { PostsService } from './posts.service'

@Module({
  providers: [{ provide: 'PostsService', useClass: PostsService }],
  controllers: [PostsController]
})
export class PostsModule {}
