import { Module } from '@nestjs/common'
import { ConfigModule } from '@nestjs/config'

import { CacheModule } from './cache/cache.module'
import { HealthModule } from './health/health.module'
import { LoggingModule } from './logging/logging.module'
import { PrismaModule } from './prisma/prisma.module'
import { CommentsModule } from './comments/comments.module'

@Module({
  imports: [ConfigModule.forRoot(), LoggingModule, PrismaModule, CacheModule, HealthModule, CommentsModule]
})
export class AppModule {}
