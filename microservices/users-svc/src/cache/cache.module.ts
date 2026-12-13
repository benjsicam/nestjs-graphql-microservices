import { Global, Inject, Module, OnApplicationShutdown, OnModuleInit } from '@nestjs/common'
import { ConfigModule, ConfigService } from '@nestjs/config'
import { PinoLogger } from 'nestjs-pino'

import Redis from 'ioredis'

import { CACHE_REDIS, EntityCache } from './entity-cache'
import { ENV } from '../commons/env.constants'
import { SERVICE_NAME } from '../logging/logger.options'

/**
 * The Redis client of the read cache (see EntityCache). The service starts and serves without Redis: reads then go
 * to the database, and only the writes that must invalidate a cached record wait for it.
 */
@Global()
@Module({
  imports: [ConfigModule],
  providers: [
    {
      provide: CACHE_REDIS,
      inject: [ConfigService],
      useFactory: (configService: ConfigService): Redis =>
        new Redis({
          host: configService.get<string>(ENV.REDIS_HOST),
          port: configService.get<number>(ENV.REDIS_PORT),
          password: configService.get<string>(ENV.REDIS_PASSWORD),
          keyPrefix: `${SERVICE_NAME}:`,
          lazyConnect: true,
          // A cache that is slow to answer is skipped, not waited for
          maxRetriesPerRequest: 1,
          commandTimeout: 500
        })
    },
    EntityCache
  ],
  exports: [EntityCache]
})
export class CacheModule implements OnModuleInit, OnApplicationShutdown {
  private unavailable = false

  constructor(
    @Inject(CACHE_REDIS) private readonly redis: Redis,
    private readonly logger: PinoLogger
  ) {
    logger.setContext(CacheModule.name)
  }

  onModuleInit(): void {
    // One line when the cache goes away and one when it is back, rather than one for each reconnection attempt
    this.redis.on('error', (error: Error) => {
      if (this.unavailable) return

      this.unavailable = true
      this.logger.warn({ err: error }, 'Cache unavailable: reading from the database')
    })
    this.redis.on('ready', () => {
      if (!this.unavailable) return

      this.unavailable = false
      this.logger.info('Cache available again')
    })

    // Not awaited: the service does not need the cache to start, and ioredis keeps reconnecting
    this.redis.connect().catch(() => undefined)
  }

  // QUIT, rather than closing the socket, lets the commands already sent get their answers
  async onApplicationShutdown(): Promise<void> {
    await this.redis.quit().catch(() => this.redis.disconnect())
  }
}
