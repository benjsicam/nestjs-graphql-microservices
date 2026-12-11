import { Test } from '@nestjs/testing'
import { RedisPubSub } from 'graphql-redis-subscriptions'

import { AppModule } from './app.module'
import { HEALTH_CLIENTS } from './health/health.controller'

describe('AppModule', () => {
  beforeAll(() => {
    Object.assign(process.env, {
      JWT_ACCESSTOKEN_SECRET: 'access-secret',
      JWT_REFRESHTOKEN_SECRET: 'refresh-secret',
      USERS_SVC_URL: 'localhost:50051',
      POSTS_SVC_URL: 'localhost:50052',
      COMMENTS_SVC_URL: 'localhost:50053',
      REDIS_HOST: 'localhost',
      REDIS_PORT: '6379'
    })
    delete process.env.MAILER_SVC_URL
  })

  it.each(['production', 'development'])('builds the real gRPC clients and Redis pub/sub (%s)', async (env) => {
    process.env.NODE_ENV = env

    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile()

    expect(moduleRef.get('UsersServiceClient').getService).toBeDefined()
    expect(moduleRef.get('PostsServiceClient').getService).toBeDefined()
    expect(moduleRef.get('CommentsServiceClient').getService).toBeDefined()
    expect(moduleRef.get('PubSubService', { strict: false })).toBeInstanceOf(RedisPubSub)
    expect(Object.keys(moduleRef.get(HEALTH_CLIENTS))).toEqual(['users', 'posts', 'comments'])

    await moduleRef.get<RedisPubSub>('PubSubService', { strict: false }).close()
  })
})
