import { Module } from '@nestjs/common'
import { ConfigModule, ConfigService } from '@nestjs/config'

import Redis, { RedisOptions } from 'ioredis'
import { RedisPubSub } from 'graphql-redis-subscriptions'
import { ENV } from './env.constants'
import { PUB_SUB_SERVICE } from './commons.constants'

@Module({
  imports: [ConfigModule],
  providers: [
    {
      provide: PUB_SUB_SERVICE,
      useFactory: async (configService: ConfigService): Promise<RedisPubSub> => {
        const redisOptions: RedisOptions = {
          host: configService.get<string>(ENV.REDIS_HOST),
          port: configService.get<number>(ENV.REDIS_PORT),
          password: configService.get<string>(ENV.REDIS_PASSWORD),
          keyPrefix: configService.get<string>(ENV.NODE_ENV),
          lazyConnect: true
        }

        return new RedisPubSub({
          publisher: new Redis(redisOptions),
          subscriber: new Redis(redisOptions)
        })
      },
      inject: [ConfigService]
    }
  ],
  exports: [PUB_SUB_SERVICE]
})
export class CommonsModule {}
