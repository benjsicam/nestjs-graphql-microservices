import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { NestFastifyApplication } from '@nestjs/platform-fastify'
import Redis from 'ioredis'
import request from 'supertest'

import { startApp } from './testing/app'
import { setCookies } from './testing/http'

describe('API gateway in production (end to end)', () => {
  let app: NestFastifyApplication
  let redis: Redis

  const api = () => request(app.getHttpServer())

  const gql = async (query: string, variables: Record<string, any> = {}, headers: Record<string, string> = {}) => {
    const response = await api().post('/').set(headers).send({ query, variables })

    return { body: response.body, cookies: setCookies(response) }
  }

  beforeAll(async () => {
    ;({ app, redis } = await startApp({ NODE_ENV: 'production' }))
  })

  afterAll(async () => {
    await app.close()
    process.env.NODE_ENV = 'test'
  })

  it('does not serve GraphiQL', async () => {
    const response = await api().get('/graphiql')

    expect(response.status).toBe(404)
  })

  it('refuses introspection', async () => {
    const { body } = await gql('{ __schema { types { name } } }')

    expect(body.errors[0].message).toContain('introspection')
    expect(body.data).toBeUndefined()
  })

  it('does not suggest field names', async () => {
    const { body } = await gql('{ postCoun }')

    expect(body.errors[0].message).toBe('Cannot query field "postCoun" on type "Query". [Suggestion hidden]')
  })

  it('sends the auth cookies over HTTPS only', async () => {
    const email = 'jane@example.com'
    const password = 'correct horse battery'

    await gql('mutation($data: SignupUserInput!) { signup(data: $data) { user { id } } }', { data: { name: 'Jane', email, password } })

    const { cookies } = await gql('mutation($data: LoginUserInput!) { login(data: $data) { user { id } } }', { data: { email, password } })

    expect(cookies).toEqual([
      expect.stringMatching(/^access-token=[\w.-]+; Max-Age=1800; Path=\/; Expires=[^;]+ GMT; HttpOnly; Secure; SameSite=Strict$/),
      expect.stringMatching(/^refresh-token=[\w.-]+; Max-Age=172800; Path=\/; Expires=[^;]+ GMT; HttpOnly; Secure; SameSite=Strict$/)
    ])
  })

  it('ignores X-Forwarded-For unless TRUST_PROXY trusts the peer', async () => {
    await redis.flushall()

    await gql('mutation($data: LoginUserInput!) { login(data: $data) { user { id } } }', { data: { email: 'x@example.com', password: 'whatever password' } }, { 'x-forwarded-for': '10.0.0.1' })

    await expect(redis.get('ratelimit:loginPerIp:127.0.0.1')).resolves.toBe('1')
    await expect(redis.get('ratelimit:loginPerIp:10.0.0.1')).resolves.toBeNull()
  })
})
