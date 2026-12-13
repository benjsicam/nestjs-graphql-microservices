import { Module } from '@nestjs/common'
import { ConfigModule, ConfigService } from '@nestjs/config'

import Redis, { RedisOptions } from 'ioredis'
import { RedisPubSub } from 'graphql-redis-subscriptions'

export const PUB_SUB_SERVICE = 'PubSubService'

@Module({
  imports: [ConfigModule],
  providers: [
    {
      provide: PUB_SUB_SERVICE,
      useFactory: async (configService: ConfigService): Promise<RedisPubSub> => {
        const redisOptions: RedisOptions = {
          host: configService.get<string>('REDIS_HOST'),
          port: configService.get<number>('REDIS_PORT'),
          password: configService.get<string>('REDIS_PASSWORD'),
          keyPrefix: configService.get<string>('NODE_ENV'),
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
