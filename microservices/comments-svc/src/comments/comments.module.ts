import { Module } from '@nestjs/common'
import { LoggerModule } from 'nestjs-pino'

import { CommentsController } from './comments.controller'
import { CommentsService } from './comments.service'

@Module({
  imports: [LoggerModule],
  providers: [{ provide: 'CommentsService', useClass: CommentsService }],
  controllers: [CommentsController]
})
export class CommentsModule {}
