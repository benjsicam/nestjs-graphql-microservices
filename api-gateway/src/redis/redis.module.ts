import { Inject, Module, OnApplicationShutdown } from '@nestjs/common'
import { ConfigModule, ConfigService } from '@nestjs/config'

import Redis from 'ioredis'

/** The Redis client for the gateway's own state (rate limits, refresh token sessions), shared by every replica. */
export const REDIS = 'RedisClient'

@Module({
  imports: [ConfigModule],
  providers: [
    {
      provide: REDIS,
      inject: [ConfigService],
      useFactory: (configService: ConfigService): Redis =>
        new Redis({
          host: configService.get<string>('REDIS_HOST'),
          port: configService.get<number>('REDIS_PORT'),
          password: configService.get<string>('REDIS_PASSWORD'),
          keyPrefix: 'gateway:',
          lazyConnect: true,
          // Fail a request quickly, rather than holding it, while Redis is unreachable
          maxRetriesPerRequest: 1,
          commandTimeout: 2000
        })
    }
  ],
  exports: [REDIS]
})
export class RedisModule implements OnApplicationShutdown {
  constructor(@Inject(REDIS) private readonly redis: Redis) {}

  // After the HTTP server has closed, so that requests still in flight can finish
  onApplicationShutdown(): void {
    this.redis.disconnect()
  }
}
