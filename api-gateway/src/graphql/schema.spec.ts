import { readFileSync } from 'fs'
import { join } from 'path'

import { FastifyAdapter, NestFastifyApplication } from '@nestjs/platform-fastify'
import { GraphQLSchemaHost } from '@nestjs/graphql'
import { Test } from '@nestjs/testing'
import { GraphQLSchema, parse, printSchema, validate } from 'graphql'
import { PubSub } from 'graphql-subscriptions'

import { AppModule } from '../app.module'
import { HEALTH_CLIENTS } from '../health/health.controller'
import { FakeService, fakeClient } from '../testing/fake-backend'

describe('GraphQL schema', () => {
  let app: NestFastifyApplication
  let schema: GraphQLSchema

  beforeAll(async () => {
    Object.assign(process.env, { JWT_ACCESSTOKEN_SECRET: 'access-secret', JWT_REFRESHTOKEN_SECRET: 'refresh-secret' })

    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider('UsersServiceClient')
      .useValue(fakeClient(new FakeService()))
      .overrideProvider('PostsServiceClient')
      .useValue(fakeClient(new FakeService()))
      .overrideProvider('CommentsServiceClient')
      .useValue(fakeClient(new FakeService()))
      .overrideProvider('PubSubService')
      .useValue(new PubSub())
      .overrideProvider(HEALTH_CLIENTS)
      .useValue({})
      .compile()

    app = moduleRef.createNestApplication<NestFastifyApplication>(new FastifyAdapter(), { logger: false })
    await app.init()

    schema = app.get(GraphQLSchemaHost).schema
  })

  afterAll(async () => {
    await app.close()
  })

  // The schema is generated from the code. A change to the snapshot is a change to the API that clients see:
  // review it, then update it with `npm test -- -u`.
  it('matches the reviewed schema', () => {
    expect(printSchema(schema)).toMatchSnapshot()
  })

  it('accepts every sample operation offered in GraphiQL', () => {
    const examples = parse(readFileSync(join(__dirname, 'examples.graphql'), 'utf8'))

    expect(validate(schema, examples)).toEqual([])
  })
})
