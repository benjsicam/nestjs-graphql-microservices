import { Module } from '@nestjs/common'

import { CommentsController } from './comments.controller'
import { CommentsService } from './comments.service'

@Module({
  providers: [{ provide: 'CommentsService', useClass: CommentsService }],
  controllers: [CommentsController]
})
export class CommentsModule {}
