import { Inject, Module, OnApplicationShutdown } from '@nestjs/common'
import { ConfigModule, ConfigService } from '@nestjs/config'

import Redis from 'ioredis'
import { ENV } from '../commons/env.constants'

/** The Redis client for the gateway's own state (rate limits, refresh token sessions), shared by every replica. */
export const REDIS = 'RedisClient'

/** The prefix of every key the gateway keeps in Redis. */
export const REDIS_KEY_PREFIX = 'gateway:'

@Module({
  imports: [ConfigModule],
  providers: [
    {
      provide: REDIS,
      inject: [ConfigService],
      useFactory: (configService: ConfigService): Redis =>
        new Redis({
          host: configService.get<string>(ENV.REDIS_HOST),
          port: configService.get<number>(ENV.REDIS_PORT),
          password: configService.get<string>(ENV.REDIS_PASSWORD),
          keyPrefix: REDIS_KEY_PREFIX,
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
