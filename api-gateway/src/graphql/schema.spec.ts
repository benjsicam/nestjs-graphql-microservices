import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { GraphQLSchemaHost } from '@nestjs/graphql'
import { NestFastifyApplication } from '@nestjs/platform-fastify'
import { lexicographicSortSchema, printSchema } from 'graphql'

import { startApp } from '../testing/app'

/**
 * The schema is code first, built from the decorated classes when the gateway starts. Its SDL is kept in
 * api-gateway/schema.graphql, where clients (the web app's GraphQL Code Generator) read it: this test fails when the
 * file no longer matches the code. Update it with `npm run schema:update`.
 */
describe('GraphQL schema', () => {
  let app: NestFastifyApplication

  beforeAll(async () => {
    ;({ app } = await startApp())
  })

  afterAll(async () => {
    await app.close()
  })

  it('matches schema.graphql', async () => {
    const sdl = printSchema(lexicographicSortSchema(app.get(GraphQLSchemaHost).schema))

    await expect(`${sdl}\n`).toMatchFileSnapshot('../../schema.graphql')
  })
})
