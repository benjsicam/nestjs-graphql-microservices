import { Module } from '@nestjs/common'

import { CommentsController } from './comments.controller'
import { CommentsService } from './comments.service'
import { COMMENTS_SERVICE } from './comments.constants'

@Module({
  providers: [{ provide: COMMENTS_SERVICE, useClass: CommentsService }],
  controllers: [CommentsController]
})
export class CommentsModule {}
