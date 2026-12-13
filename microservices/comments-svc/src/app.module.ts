import { Module } from '@nestjs/common'
import { ConfigModule } from '@nestjs/config'

import { HealthModule } from './health/health.module'
import { LoggingModule } from './logging/logging.module'
import { PrismaModule } from './prisma/prisma.module'
import { CommentsModule } from './comments/comments.module'

@Module({
  imports: [ConfigModule.forRoot(), LoggingModule, PrismaModule, HealthModule, CommentsModule]
})
export class AppModule {}
