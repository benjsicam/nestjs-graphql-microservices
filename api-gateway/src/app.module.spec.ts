import { beforeAll, describe, expect, it } from 'vitest'

import { Test } from '@nestjs/testing'
import { RedisPubSub } from 'graphql-redis-subscriptions'
import Redis from 'ioredis'

import { AppModule } from './app.module'
import { HEALTH_CLIENTS } from './health/health.controller'
import { REDIS } from './redis/redis.module'
import { USERS_SERVICE_CLIENT } from './users/users.constants'
import { POSTS_SERVICE_CLIENT } from './posts/posts.constants'
import { COMMENTS_SERVICE_CLIENT } from './comments/comments.constants'
import { MAILER_SERVICE_CLIENT } from './mailer/mailer.constants'
import { PUB_SUB_SERVICE } from './commons/commons.constants'
import { TracedPubSub } from './commons/traced-pubsub'

describe('AppModule', () => {
  beforeAll(() => {
    Object.assign(process.env, {
      JWT_ACCESSTOKEN_SECRET: 'access-secret',
      JWT_REFRESHTOKEN_SECRET: 'refresh-secret',
      USERS_SVC_URL: 'localhost:50051',
      POSTS_SVC_URL: 'localhost:50052',
      COMMENTS_SVC_URL: 'localhost:50053',
      REDIS_HOST: 'localhost',
      REDIS_PORT: '6379',
      PASSWORD_RESET_URL: 'https://app.example.com/reset-password'
    })
    delete process.env.MAILER_SVC_URL
  })

  it.each(['production', 'development'])('builds the real gRPC clients and Redis pub/sub (%s)', async (env) => {
    process.env.NODE_ENV = env

    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile()

    expect(moduleRef.get(USERS_SERVICE_CLIENT).getService).toBeDefined()
    expect(moduleRef.get(POSTS_SERVICE_CLIENT).getService).toBeDefined()
    expect(moduleRef.get(COMMENTS_SERVICE_CLIENT).getService).toBeDefined()
    expect(moduleRef.get(MAILER_SERVICE_CLIENT, { strict: false }).getService).toBeDefined()
    expect(moduleRef.get<TracedPubSub>(PUB_SUB_SERVICE, { strict: false }).engine).toBeInstanceOf(RedisPubSub)
    expect(Object.keys(moduleRef.get(HEALTH_CLIENTS))).toEqual(['users', 'posts', 'comments'])
    // Connects on first use
    expect(moduleRef.get(REDIS, { strict: false })).toEqual(expect.objectContaining({ status: 'wait', options: expect.objectContaining({ keyPrefix: 'gateway:' }) }))
    expect(moduleRef.get(REDIS, { strict: false })).toBeInstanceOf(Redis)

    await (moduleRef.get<TracedPubSub>(PUB_SUB_SERVICE, { strict: false }).engine as RedisPubSub).close()
  })
})
