import { Module } from '@nestjs/common'
import { ConfigModule } from '@nestjs/config'

import { CacheModule } from './cache/cache.module'
import { HealthModule } from './health/health.module'
import { LoggingModule } from './logging/logging.module'
import { TracingModule } from './tracing/tracing.module'
import { PrismaModule } from './prisma/prisma.module'
import { PostsModule } from './posts/posts.module'

@Module({
  imports: [ConfigModule.forRoot(), LoggingModule, TracingModule, PrismaModule, CacheModule, HealthModule, PostsModule]
})
export class AppModule {}
