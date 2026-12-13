import { NestFastifyApplication } from '@nestjs/platform-fastify'

import { startApp } from './testing/app'

describe('API gateway in production (end to end)', () => {
  let app: NestFastifyApplication
  let url: string

  const gql = async (query: string, variables: Record<string, any> = {}) => {
    const response = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ query, variables }) })

    return { body: (await response.json()) as any, cookies: response.headers.getSetCookie() }
  }

  beforeAll(async () => {
    ;({ app, url } = await startApp({ NODE_ENV: 'production' }))
  })

  afterAll(async () => {
    await app.close()
    process.env.NODE_ENV = 'test'
  })

  it('does not serve GraphiQL', async () => {
    const response = await fetch(`${url}graphiql`)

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
})
