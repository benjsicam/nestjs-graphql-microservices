import { Module } from '@nestjs/common'
import { LoggerModule } from 'nestjs-pino'

import { PostsController } from './posts.controller'
import { PostsService } from './posts.service'

@Module({
  imports: [LoggerModule],
  providers: [{ provide: 'PostsService', useClass: PostsService }],
  controllers: [PostsController]
})
export class PostsModule {}
