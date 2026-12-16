import { vi, type Mock } from 'vitest'

import { AddressInfo } from 'net'

import { NestFastifyApplication } from '@nestjs/platform-fastify'
import { Test } from '@nestjs/testing'
import { PubSub } from 'graphql-subscriptions'
import Redis from 'ioredis'
import RedisMock from 'ioredis-mock'
import { of } from 'rxjs'

import { AppModule } from '../app.module'
import { createAdapter, setupApp } from '../app.setup'
import { HEALTH_CLIENTS } from '../health/health.controller'
import { REDIS, REDIS_KEY_PREFIX } from '../redis/redis.module'
import { FakeService, fakeClient } from './fake-backend'
import { USERS_SERVICE_CLIENT } from '../users/users.constants'
import { POSTS_SERVICE_CLIENT } from '../posts/posts.constants'
import { COMMENTS_SERVICE_CLIENT } from '../comments/comments.constants'
import { MAILER_SERVICE_CLIENT } from '../mailer/mailer.constants'
import { PUB_SUB_SERVICE } from '../commons/commons.constants'
import { TracedPubSub } from '../commons/traced-pubsub'

export interface TestApp {
  app: NestFastifyApplication
  url: string
  users: FakeService
  posts: FakeService
  comments: FakeService
  health: Record<string, Mock>
  redis: Redis
  /** mailer-svc's send */
  mailer: { send: Mock }
}

/** The mails sent so far, with their data decoded. */
export const sentMails = (mailer: { send: Mock }): { template: string; to: string; data: Record<string, any> }[] =>
  mailer.send.mock.calls.map(([{ template, to, data }]) => ({ template, to, data: JSON.parse(Buffer.from(data).toString()) }))

/** Starts the whole gateway on a free port, with in-memory fakes of the microservices, the Redis pub/sub and Redis. */
export const startApp = async (env: Record<string, string> = {}): Promise<TestApp> => {
  Object.assign(process.env, {
    NODE_ENV: 'test',
    LOG_LEVEL: 'silent',
    JWT_ACCESSTOKEN_SECRET: 'access-secret',
    JWT_REFRESHTOKEN_SECRET: 'refresh-secret',
    JWT_ISSUER: 'application',
    JWT_AUDIENCE: 'public',
    USERS_SVC_URL: 'localhost:1',
    POSTS_SVC_URL: 'localhost:2',
    COMMENTS_SVC_URL: 'localhost:3',
    MAILER_SVC_URL: 'localhost:4',
    PASSWORD_RESET_URL: 'https://app.example.com/reset-password',
    CORS_ORIGINS: '',
    TRUST_PROXY: '',
    ...env
  })

  const users = new FakeService(['password'])
  const posts = new FakeService()
  const comments = new FakeService()
  const health = { users: vi.fn(), posts: vi.fn() }
  const mailer = { send: vi.fn(() => of({ isSent: true })) }
  // In memory, and running the Lua scripts. Instances share their data, so a test file flushes it between tests.
  const redis: Redis = new RedisMock({ keyPrefix: REDIS_KEY_PREFIX })

  const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(USERS_SERVICE_CLIENT)
    .useValue(fakeClient(users))
    .overrideProvider(POSTS_SERVICE_CLIENT)
    .useValue(fakeClient(posts))
    .overrideProvider(COMMENTS_SERVICE_CLIENT)
    .useValue(fakeClient(comments))
    .overrideProvider(MAILER_SERVICE_CLIENT)
    .useValue(fakeClient(mailer))
    .overrideProvider(PUB_SUB_SERVICE)
    .useValue(new TracedPubSub(new PubSub()))
    .overrideProvider(REDIS)
    .useValue(redis)
    .overrideProvider(HEALTH_CLIENTS)
    .useValue({ users: fakeClient({ check: health.users }), posts: fakeClient({ check: health.posts }) })
    .compile()

  const app = await setupApp(moduleRef.createNestApplication<NestFastifyApplication>(createAdapter(), { logger: false }))

  await app.listen(0, '127.0.0.1')

  return { app, url: `http://127.0.0.1:${(app.getHttpServer().address() as AddressInfo).port}/`, users, posts, comments, health, redis, mailer }
}
