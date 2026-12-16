import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi, type Mock } from 'vitest'

import { readFileSync } from 'fs'
import { join } from 'path'

import { GraphQLSchemaHost } from '@nestjs/graphql'
import { JwtService } from '@nestjs/jwt'
import { NestFastifyApplication } from '@nestjs/platform-fastify'
import { Kind, NoUnusedFragmentsRule, parse, print, specifiedRules, validate } from 'graphql'
import { createClient, Client } from 'graphql-ws'
import Redis from 'ioredis'
import { NEVER, from, lastValueFrom, of, throwError } from 'rxjs'
import request from 'supertest'
import WebSocket from 'ws'

import { RATE_LIMITS, accountKey } from './auth/rate-limiter'
import { visibleTo } from './posts/post.model'
import { PasswordUtils } from './utils/password.utils'
import { currentRequestId } from './logging/request-context'
import { LIMITS, limitRules } from './graphql/limits'
import { CSRF_HEADER } from './graphql/security'
import { sentMails, startApp } from './testing/app'
import { FakeService } from './testing/fake-backend'
import { setCookies } from './testing/http'
import { JWT_ACCESS_TOKEN_SERVICE, JWT_REFRESH_TOKEN_SERVICE } from './auth/auth.constants'

describe('API gateway (end to end)', () => {
  let app: NestFastifyApplication
  let url: string
  let users: FakeService
  let posts: FakeService
  let comments: FakeService
  let health: Record<string, Mock>
  let redis: Redis
  let mailer: { send: Mock }

  const ALLOWED_ORIGIN = 'https://app.example.com'

  // Over HTTP, through the whole Nest application. Subscriptions need a WebSocket, so they connect to url instead.
  const api = () => request(app.getHttpServer())

  const gql = async (query: string, variables: Record<string, any> = {}, cookie = '', headers: Record<string, string> = {}) => {
    const response = await api()
      .post('/')
      .set({ ...(cookie && { cookie }), ...headers })
      .send({ query, variables })

    return { body: response.body, cookies: setCookies(response), response }
  }

  const cookieHeader = (cookies: string[]) => cookies.map((cookie) => cookie.split(';')[0]).join('; ')

  const signupAndLogin = async (email = 'jane@example.com', password = 'correct horse battery') => {
    await gql('mutation($data: SignupUserInput!) { signup(data: $data) { user { id } } }', { data: { name: 'Jane', email, password, age: 30 } })

    const { body, cookies } = await gql('mutation($data: LoginUserInput!) { login(data: $data) { user { id email } } }', { data: { email, password } })

    return { user: body.data.login.user, cookie: cookieHeader(cookies), cookies }
  }

  beforeAll(async () => {
    ;({ app, url, users, posts, comments, health, redis, mailer } = await startApp({ CORS_ORIGINS: `${ALLOWED_ORIGIN}, https://admin.example.com/`, TRUST_PROXY: '127.0.0.1' }))
  })

  afterAll(async () => {
    await app.close()
  })

  beforeEach(async () => {
    await redis.flushall()
    for (const service of [users, posts, comments]) {
      service.rows.length = 0
      service.calls.length = 0
    }
    mailer.send.mockClear()
  })

  describe('health endpoints', () => {
    it('answers liveness', async () => {
      const response = await api().get('/healthz')

      expect(response.status).toBe(200)
      expect(response.body).toEqual({ status: 'ok' })
    })

    it('is ready when every backend is serving', async () => {
      health.users.mockReturnValue(of({ status: 'SERVING' }))
      health.posts.mockReturnValue(of({ status: 'SERVING' }))

      const response = await api().get('/readyz')

      expect(response.status).toBe(200)
      expect(response.body).toEqual({ status: 'ok', services: { users: 'SERVING', posts: 'SERVING' } })
    })

    it('is not ready when a backend is down', async () => {
      health.users.mockReturnValue(of({ status: 'NOT_SERVING' }))
      health.posts.mockReturnValue(throwError(() => new Error('14 UNAVAILABLE')))

      const response = await api().get('/readyz')

      expect(response.status).toBe(503)
      expect(response.body).toEqual({ status: 'error', services: { users: 'NOT_SERVING', posts: 'UNREACHABLE' } })
    })
  })

  describe('CSRF prevention', () => {
    const LOGOUT = JSON.stringify({ query: 'mutation { logout }' })

    it.each([
      ['a form POST', () => api().post('/').type('form').send({ query: 'mutation { logout }' })],
      [
        'a multipart POST',
        () => api().post('/').set('content-type', 'multipart/form-data; boundary=x').send('--x\r\nContent-Disposition: form-data; name="query"\r\n\r\nmutation { logout }\r\n--x--')
      ],
      ['a text/plain POST', () => api().post('/').set('content-type', 'text/plain').send(LOGOUT)],
      ['a POST without a content type', () => api().post('/').send(Buffer.from(LOGOUT))],
      ['a GET without the CSRF header', () => api().get('/').query({ query: '{ postCount }' })]
    ])('refuses %s', async (_, send) => {
      const response = await send()

      expect(response.status).toBe(403)
      expect(setCookies(response)).toEqual([])
      expect(response.body).toEqual({ errors: [{ message: 'Required CSRF header(s) not present' }] })
    })

    it('answers a GET that carries the CSRF header', async () => {
      const response = await api().get('/').query({ query: '{ postCount }' }).set(CSRF_HEADER, '1')

      expect(response.body).toEqual({ data: { postCount: 0 } })
    })

    it('does not run mutations from a GET', async () => {
      const response = await api().get('/').query({ query: 'mutation { logout }' }).set(CSRF_HEADER, '1')

      expect(response.status).toBe(405)
    })
  })

  describe('CORS', () => {
    const post = (origin: string) => api().post('/').set('origin', origin).send({ query: '{ postCount }' })

    it('shares responses, with credentials, with an allowed origin', async () => {
      const response = await post(ALLOWED_ORIGIN)

      expect(response.get('access-control-allow-origin')).toBe(ALLOWED_ORIGIN)
      expect(response.get('access-control-allow-credentials')).toBe('true')
      expect(response.get('vary')).toContain('Origin')
    })

    it('answers the preflight of an allowed origin', async () => {
      const response = await api().options('/').set({ origin: 'https://admin.example.com', 'access-control-request-method': 'POST', 'access-control-request-headers': 'content-type' })

      expect(response.status).toBe(204)
      expect(response.get('access-control-allow-origin')).toBe('https://admin.example.com')
      expect(response.get('access-control-allow-methods')).toBe('GET, POST')
      expect(response.get('access-control-allow-headers')).toBe(`content-type, ${CSRF_HEADER}`)
    })

    it.each(['https://evil.example', 'null'])('shares nothing with %s', async (origin) => {
      const response = await post(origin)

      expect(response.get('access-control-allow-origin')).toBeUndefined()
      expect(response.get('access-control-allow-credentials')).toBeUndefined()

      const preflight = await api().options('/').set({ origin, 'access-control-request-method': 'POST' })

      expect(preflight.get('access-control-allow-origin')).toBeUndefined()
    })

    it('leaves the other endpoints same-origin only', async () => {
      const response = await api().get('/healthz').set('origin', ALLOWED_ORIGIN)

      expect(response.get('access-control-allow-origin')).toBeUndefined()
    })
  })

  describe('hardening', () => {
    it('sends security headers', async () => {
      const { response } = await gql('{ postCount }')

      expect(response.get('x-content-type-options')).toBe('nosniff')
      expect(response.get('x-frame-options')).toBe('SAMEORIGIN')
      expect(response.get('strict-transport-security')).toContain('max-age=')
    })

    it('refuses a body over 1 MiB', async () => {
      const response = await api()
        .post('/')
        .send({ query: '{ postCount }', variables: { padding: 'x'.repeat(1024 * 1024) } })

      expect(response.status).toBe(413)
    })

    it.each([
      ['depth', `{ me { ${'posts { edges { node { author { '.repeat(3)}id${' } } } }'.repeat(3)} } }`, `Query depth limit of ${LIMITS.depth} exceeded`],
      ['aliases', `{ ${Array.from({ length: LIMITS.aliases + 1 }, (_, i) => `a${i}: postCount`).join(' ')} }`, `Aliases limit of ${LIMITS.aliases} exceeded`],
      ['directives', `{ postCount ${'@include(if: true) '.repeat(LIMITS.directives + 1)}}`, `Directives limit of ${LIMITS.directives} exceeded`],
      ['tokens', `{ ${'postCount '.repeat(LIMITS.tokens)}}`, `Token limit of ${LIMITS.tokens} exceeded`]
    ])('refuses an operation over the %s limit', async (_, query, message) => {
      const { body } = await gql(query)

      expect(body.data).toBeUndefined()
      expect(body.errors[0].message).toContain(message)
    })

    it('refuses a page over 100 records', async () => {
      const { body } = await gql('{ posts(first: 1000) { edges { node { id } } } }')

      expect(body.errors).toEqual([expect.objectContaining({ message: 'first and last must be between 1 and 100.', extensions: { code: 'BAD_USER_INPUT' } })])
    })

    it('accepts every sample operation offered in GraphiQL', () => {
      const schema = app.get(GraphQLSchemaHost).schema
      const examples = parse(readFileSync(join(__dirname, 'graphql', 'examples.graphql'), 'utf8'))
      const fragments = examples.definitions.filter(({ kind }) => kind === Kind.FRAGMENT_DEFINITION)

      // Each operation is sent on its own, with the fragments it uses
      for (const operation of examples.definitions.filter(({ kind }) => kind === Kind.OPERATION_DEFINITION)) {
        const document = parse(print({ kind: Kind.DOCUMENT, definitions: [operation, ...fragments] }), { maxTokens: LIMITS.tokens })

        expect(validate(schema, document, [...specifiedRules.filter((rule) => rule !== NoUnusedFragmentsRule), ...limitRules()])).toEqual([])
      }
    })

    it('masks unexpected errors', async () => {
      const { cookie } = await signupAndLogin()

      const count = vi.spyOn(users, 'count').mockReturnValue(throwError(() => new Error('connect ECONNREFUSED 10.0.0.12:5432')))

      try {
        const { body, response } = await gql('{ userCount }', {}, cookie)
        const requestId = response.headers['x-request-id']

        // The request id, which the logged error carries too, but nothing of the error itself
        expect(body.errors).toEqual([{ message: 'Unexpected error.', locations: [{ line: 1, column: 3 }], path: ['userCount'], extensions: { code: 'INTERNAL_SERVER_ERROR', requestId } }])
      } finally {
        count.mockRestore()
      }
    })

    it('shows the client errors of the microservices', async () => {
      const { cookie } = await signupAndLogin()

      const missing = await gql('{ post(id: "missing") { id } }', {}, cookie)

      expect(missing.body.errors).toEqual([{ message: 'Record not found.', locations: [{ line: 1, column: 3 }], path: ['post'], extensions: { code: 'NOT_FOUND' } }])
    })
  })

  describe('request ids and errors', () => {
    const UNAVAILABLE = () => throwError(() => Object.assign(new Error('14 UNAVAILABLE: No connection established'), { code: 14, details: 'No connection established' }))

    it('answers every request with its id, taking a usable X-Request-Id from the client', async () => {
      const generated = await api().get('/healthz')
      const given = await api().get('/healthz').set('x-request-id', 'edge-1234')
      const unusable = await api().get('/healthz').set('x-request-id', 'not usable')

      expect(generated.headers['x-request-id']).toMatch(/^[0-9a-f-]{36}$/)
      expect(given.headers['x-request-id']).toBe('edge-1234')
      expect(unusable.headers['x-request-id']).toMatch(/^[0-9a-f-]{36}$/)
    })

    it('runs the resolvers, and so the calls to the microservices, with the request id', async () => {
      const { cookie } = await signupAndLogin()
      const seen: (string | undefined)[] = []
      const count = users.count.bind(users)
      const spy = vi.spyOn(users, 'count').mockImplementation((query) => {
        seen.push(currentRequestId())

        return count(query)
      })

      try {
        const { response } = await gql('{ userCount }', {}, cookie, { 'x-request-id': 'edge-1234' })

        expect(response.headers['x-request-id']).toBe('edge-1234')
        expect(seen).toEqual(['edge-1234'])
      } finally {
        spy.mockRestore()
      }
    })

    it('does not answer a login while the users service is down as a wrong password', async () => {
      const findFirst = vi.spyOn(users, 'findFirst').mockImplementation(UNAVAILABLE)

      try {
        const { body } = await gql('mutation($data: LoginUserInput!) { login(data: $data) { user { id } } }', { data: { email: 'jane@example.com', password: 'correct horse battery' } })

        expect(body.errors).toEqual([expect.objectContaining({ message: 'Unexpected error.', extensions: expect.objectContaining({ code: 'INTERNAL_SERVER_ERROR' }) })])
      } finally {
        findFirst.mockRestore()
      }
    })

    it('does not answer a request while the users service is down as unauthenticated', async () => {
      const { cookie } = await signupAndLogin()
      const findUnique = vi.spyOn(users, 'findUnique').mockImplementation(UNAVAILABLE)

      try {
        const { body } = await gql('{ userCount }', {}, cookie)

        expect(body.errors).toEqual([expect.objectContaining({ message: 'Unexpected error.', extensions: expect.objectContaining({ code: 'INTERNAL_SERVER_ERROR' }) })])
      } finally {
        findUnique.mockRestore()
      }
    })

    it('does not answer a token refresh while the users service is down as unauthenticated', async () => {
      const { cookie } = await signupAndLogin()
      const findUnique = vi.spyOn(users, 'findUnique').mockImplementation(UNAVAILABLE)

      try {
        const { body } = await gql('mutation { refreshToken { user { id } } }', {}, cookie)

        expect(body.errors).toEqual([expect.objectContaining({ message: 'Unexpected error.', extensions: expect.objectContaining({ code: 'INTERNAL_SERVER_ERROR' }) })])
      } finally {
        findUnique.mockRestore()
      }
    })
  })

  describe('GraphiQL', () => {
    it('is served on /graphiql, with subscriptions over WebSocket', async () => {
      const response = await api().get('/graphiql')

      expect(response.status).toBe(200)
      expect(response.get('content-type')).toBe('text/html; charset=utf-8')
      expect(response.text).toContain('"subscriptionsProtocol":"WS"')
    })

    it('leaves the API path to GraphQL requests', async () => {
      const response = await api().get('/').set('accept', 'text/html')

      expect(response.status).not.toBe(200)
    })
  })

  describe('auth', () => {
    it('keeps a session for two days without a visit, as long as its refresh cookie, and an access token for half an hour', async () => {
      const { cookies } = await signupAndLogin()
      const lifetime = (cookie: string): number => {
        const { iat, exp } = JSON.parse(Buffer.from(cookie.split(';')[0].split('=')[1].split('.')[1], 'base64url').toString())

        return exp - iat
      }

      expect(cookies.map(lifetime)).toEqual([1800, 172800])
    })

    it('signs up, logs in, reads the profile and logs out', async () => {
      const { user, cookie, cookies } = await signupAndLogin()

      expect(cookies.map((value) => value.split('=')[0])).toEqual(['access-token', 'refresh-token'])
      // Not readable by scripts, never sent cross-site, and (see the production tests) HTTPS only in production
      expect(cookies[0]).toMatch(/^access-token=[\w.-]+; Max-Age=1800; Path=\/; Expires=[^;]+ GMT; HttpOnly; SameSite=Strict$/)
      expect(cookies[1]).toMatch(/^refresh-token=[\w.-]+; Max-Age=172800; Path=\/; Expires=[^;]+ GMT; HttpOnly; SameSite=Strict$/)
      expect(users.rows[0].password).not.toBe('correct horse battery')

      const me = await gql('{ me { id name email age createdAt } }', {}, cookie)
      expect(me.body.data.me).toEqual(expect.objectContaining({ id: user.id, name: 'Jane', email: 'jane@example.com', age: 30 }))

      const logout = await gql('mutation { logout }', {}, cookie)
      expect(logout.body.data.logout).toBe(true)
      expect(logout.cookies).toEqual([
        expect.stringMatching(/^access-token=; Max-Age=0; Path=\/; Expires=[^;]+ GMT; HttpOnly; SameSite=Strict$/),
        expect.stringMatching(/^refresh-token=; Max-Age=0; Path=\/; Expires=[^;]+ GMT; HttpOnly; SameSite=Strict$/)
      ])
    })

    const REFRESH = 'mutation { refreshToken { user { id } } }'

    const expectUnauthorized = (body: any) => expect(body.errors).toEqual([expect.objectContaining({ message: 'Unauthorized', extensions: { code: 'UNAUTHENTICATED' } })])

    const clearedCookies = [expect.stringMatching(/^access-token=; Max-Age=0;/), expect.stringMatching(/^refresh-token=; Max-Age=0;/)]

    it('refreshes tokens with the refresh cookie, which then gives a new refresh token', async () => {
      const { user, cookie } = await signupAndLogin()

      const first = await gql(REFRESH, {}, cookie)

      expect(first.body.data.refreshToken.user.id).toBe(user.id)
      expect(first.cookies).toHaveLength(2)

      const second = await gql(REFRESH, {}, cookieHeader(first.cookies))

      expect(second.body.data.refreshToken.user.id).toBe(user.id)

      // The payload is the user's own: it shows them their email
      const third = await gql('mutation { refreshToken { user { id email } } }', {}, cookieHeader(second.cookies))

      expect(third.body.data.refreshToken.user).toEqual({ id: user.id, email: user.email })
      expect(cookieHeader(second.cookies)).not.toBe(cookieHeader(first.cookies))
    })

    it('takes a refresh token once, and revokes its session when it comes back', async () => {
      const { cookie } = await signupAndLogin()

      const refreshed = await gql(REFRESH, {}, cookie)

      // The old token again: whoever holds it, the session is revoked and its cookies cleared
      const replay = await gql(REFRESH, {}, cookie)

      expectUnauthorized(replay.body)
      expect(replay.cookies).toEqual(clearedCookies)

      // So the token it had been replaced with no longer works either
      const after = await gql(REFRESH, {}, cookieHeader(refreshed.cookies))

      expectUnauthorized(after.body)
    })

    it('revokes the refresh token at logout, and only that session', async () => {
      const { cookie } = await signupAndLogin()
      const other = await gql('mutation($data: LoginUserInput!) { login(data: $data) { user { id } } }', { data: { email: 'jane@example.com', password: 'correct horse battery' } })

      await gql('mutation { logout }', {}, cookie)

      const { body, cookies } = await gql(REFRESH, {}, cookie)

      expectUnauthorized(body)
      expect(cookies).toEqual(clearedCookies)

      const stillLoggedIn = await gql(REFRESH, {}, cookieHeader(other.cookies))

      expect(stillLoggedIn.body.errors).toBeUndefined()
    })

    it.each([
      ['no cookie', ''],
      ['an invalid refresh token', 'refresh-token=not-a-token']
    ])('logs out with %s', async (_, cookie) => {
      const { body, cookies } = await gql('mutation { logout }', {}, cookie)

      expect(body.data.logout).toBe(true)
      expect(cookies).toEqual(clearedCookies)
    })

    it.each([
      [
        'password',
        'mutation($data: UpdatePasswordInput) { updatePassword(data: $data) { user { id } } }',
        { currentPassword: 'correct horse battery', newPassword: 'new password 1', confirmPassword: 'new password 1' },
        { email: 'jane@example.com', password: 'new password 1' }
      ],
      [
        'email',
        'mutation($data: UpdateEmailInput) { updateEmail(data: $data) { user { id } } }',
        { email: 'janet@example.com', currentPassword: 'correct horse battery' },
        { email: 'janet@example.com', password: 'correct horse battery' }
      ]
    ])('signs out every other session and access token when the %s changes, but not the one that changed it', async (_, mutation, data, credentials) => {
      const { cookie: other } = await signupAndLogin()
      const { cookie: current } = await signupAndLogin()

      const changed = await gql(mutation, { data }, current)

      expect(changed.body.errors).toBeUndefined()
      expect(changed.cookies.map((value) => value.split('=')[0])).toEqual(['access-token', 'refresh-token'])

      // The other device, and the tokens this one had before: access and refresh alike
      for (const cookie of [other, current]) {
        for (const query of ['{ me { id } }', REFRESH]) {
          expectUnauthorized((await gql(query, {}, cookie)).body)
        }
      }

      // This device carries on with the tokens it was given
      const renewed = cookieHeader(changed.cookies)

      expect((await gql('{ me { id } }', {}, renewed)).body.errors).toBeUndefined()
      expect((await gql(REFRESH, {}, renewed)).body.errors).toBeUndefined()

      // And so does a new login, with the new credentials
      const login = await gql('mutation($data: LoginUserInput!) { login(data: $data) { user { id } } }', { data: credentials })

      expect((await gql('{ me { id } }', {}, cookieHeader(login.cookies))).body.errors).toBeUndefined()
    })

    it('keeps no email or other personal data in the tokens', async () => {
      const { cookies } = await signupAndLogin()
      const tokens = cookies.map((cookie) => cookie.split(';')[0].split('=')[1]).filter(Boolean)

      expect(tokens).toHaveLength(2)

      for (const token of tokens) {
        expect(Buffer.from(token.split('.')[1], 'base64url').toString()).not.toContain('jane@example.com')
      }
    })

    it('accepts tokens issued before token versions existed (version 0)', async () => {
      const { user } = await signupAndLogin()

      const accessToken = app.get<JwtService>(JWT_ACCESS_TOKEN_SERVICE, { strict: false }).sign({ user: user.id }, { subject: user.id })
      const refreshToken = app.get<JwtService>(JWT_REFRESH_TOKEN_SERVICE, { strict: false }).sign({ user: user.email, fam: 'legacy' }, { subject: user.id, jwtid: 'legacy-token' })

      await redis.set('refresh:legacy', 'legacy-token', 'PX', 60000)

      expect((await gql('{ me { id } }', {}, `access-token=${accessToken}`)).body.data.me.id).toBe(user.id)
      expect((await gql(REFRESH, {}, `refresh-token=${refreshToken}`)).body.errors).toBeUndefined()
    })

    it('refuses a refresh token without a session, such as one issued before sessions existed', async () => {
      const { user } = await signupAndLogin()

      const legacy = app.get<JwtService>(JWT_REFRESH_TOKEN_SERVICE, { strict: false }).sign({ user: user.email }, { subject: user.id })

      const { body } = await gql(REFRESH, {}, `refresh-token=${legacy}`)

      expectUnauthorized(body)
    })

    it('rejects a duplicate email', async () => {
      await signupAndLogin()

      const { body } = await gql('mutation($data: SignupUserInput!) { signup(data: $data) { user { id } } }', { data: { name: 'Jane', email: 'jane@example.com', password: 'another password' } })

      expect(body.errors[0].message).toBe('Email taken')
    })

    it('rejects the second of two signups that raced for one email, which the database refuses', async () => {
      // As if both had found the email free: the users service's unique index refuses the second
      vi.spyOn(users, 'count').mockReturnValueOnce(of({ count: 0 }))
      vi.spyOn(users, 'create').mockReturnValueOnce(throwError(() => Object.assign(new Error('6 ALREADY_EXISTS: Record already exists.'), { code: 6, details: 'Record already exists.' })))

      const { body } = await gql('mutation($data: SignupUserInput!) { signup(data: $data) { user { id } } }', { data: { name: 'Jane', email: 'jane@example.com', password: 'correct horse battery' } })

      expect(body.errors[0]).toEqual(expect.objectContaining({ message: 'Email taken', extensions: { code: 'BAD_USER_INPUT' } }))
    })

    it.each([
      ['an unknown email', 'nobody@example.com', 'whatever password'],
      ['a wrong password', 'jane@example.com', 'wrong password']
    ])('rejects a login with %s, without telling which', async (_, email, password) => {
      await signupAndLogin()

      const { body, cookies } = await gql('mutation($data: LoginUserInput!) { login(data: $data) { user { id } } }', { data: { email, password } })

      expect(body.errors).toEqual([expect.objectContaining({ message: 'Unable to login', extensions: { code: 'BAD_USER_INPUT' } })])
      expect(cookies).toEqual([])
    })

    it('refuses the tokens of a deleted account', async () => {
      const { cookie } = await signupAndLogin()

      await gql('mutation { deleteAccount { count } }', {}, cookie)

      for (const query of ['{ me { id } }', 'mutation { refreshToken { user { id } } }']) {
        const { body, cookies } = await gql(query, {}, cookie)

        expect(body.errors[0]).toEqual(expect.objectContaining({ message: 'Unauthorized', extensions: { code: 'UNAUTHENTICATED' } }))
        expect(cookies).toEqual([])
      }
    })

    it('rejects anonymous calls to protected fields', async () => {
      const { body } = await gql('{ me { id } }')

      expect(body.errors[0]).toEqual(expect.objectContaining({ message: 'Unauthorized', extensions: { code: 'UNAUTHENTICATED' } }))
    })
  })

  describe('rate limiting', () => {
    const LOGIN = 'mutation($data: LoginUserInput!) { login(data: $data) { user { id } } }'
    const SIGNUP = 'mutation($data: SignupUserInput!) { signup(data: $data) { user { id } } }'

    const from = (ip: string) => ({ 'x-forwarded-for': ip })

    const login = (email: string, password: string, ip: string) => gql(LOGIN, { data: { email, password } }, '', from(ip))

    const expectLimited = ({ body, cookies, response }: Awaited<ReturnType<typeof gql>>) => {
      expect(response.status).toBe(429)
      expect(Number(response.get('retry-after'))).toBeGreaterThan(0)
      expect(body).toEqual({
        data: null,
        errors: [
          {
            message: 'Too many attempts. Try again later.',
            locations: [{ line: 1, column: expect.any(Number) }],
            path: [expect.any(String)],
            extensions: { code: 'TOO_MANY_REQUESTS', retryAfter: Number(response.get('retry-after')) }
          }
        ]
      })
      expect(cookies).toEqual([])
    }

    it.each([
      ['an existing account', 'jane@example.com'],
      ['an unknown email', 'nobody@example.com']
    ])('limits failed logins on %s alike, from one address', async (_, email) => {
      await signupAndLogin()

      for (let attempt = 0; attempt < RATE_LIMITS.loginFailuresPerAccountAndIp.limit; attempt++) {
        const { body } = await login(email, 'wrong password', '10.0.0.1')

        expect(body.errors[0].message).toBe('Unable to login')
      }

      // Even with the right password, and in another case
      expectLimited(await login(email.toUpperCase(), 'correct horse battery', '10.0.0.1'))

      // Someone else's wrong passwords do not lock the owner out
      const { body } = await login(email, 'correct horse battery', '10.0.0.2')

      expect(body.errors?.[0].message ?? 'Logged in').toBe(email === 'jane@example.com' ? 'Logged in' : 'Unable to login')
    })

    it('limits failed logins on an account from every address together, at a higher limit', async () => {
      await signupAndLogin()

      const { limit, windowMs } = RATE_LIMITS.loginFailuresPerAccount

      // As if wrong passwords had come from many addresses, one short of the limit
      await redis.set(`ratelimit:loginFailuresPerAccount:${accountKey('jane@example.com')}`, limit - 1, 'PX', windowMs)

      expect((await login('jane@example.com', 'wrong password', '10.0.3.1')).body.errors[0].message).toBe('Unable to login')

      expectLimited(await login('jane@example.com', 'correct horse battery', '10.0.3.2'))
    })

    /** Makes each password check take a while, so that parallel logins are all in flight at once. */
    const slowPasswordChecks = () => {
      const passwordUtils = app.get(PasswordUtils, { strict: false })
      const compare = passwordUtils.compare.bind(passwordUtils)

      return vi.spyOn(passwordUtils, 'compare').mockImplementation(async (password, hash) => {
        await new Promise((resolve) => setTimeout(resolve, 50))

        return compare(password, hash)
      })
    }

    it('does not let parallel wrong passwords from one address pass the limit together', async () => {
      await signupAndLogin()

      const { limit } = RATE_LIMITS.loginFailuresPerAccountAndIp
      const slow = slowPasswordChecks()
      const attempts = await Promise.all(Array.from({ length: limit + 5 }, () => login('jane@example.com', 'wrong password', '10.0.6.1'))).finally(() => slow.mockRestore())

      expect(attempts.filter(({ response }) => response.status !== 429)).toHaveLength(limit)
      attempts.filter(({ response }) => response.status === 429).forEach(expectLimited)
      await expect(redis.get(`ratelimit:loginFailuresPerAccountAndIp:${accountKey('jane@example.com')}:10.0.6.1`)).resolves.toBe(String(limit))
    })

    it('does not let parallel wrong passwords from many addresses pass the account limit together', async () => {
      await signupAndLogin()

      const { limit, windowMs } = RATE_LIMITS.loginFailuresPerAccount

      // Three failures short of the limit
      await redis.set(`ratelimit:loginFailuresPerAccount:${accountKey('jane@example.com')}`, limit - 3, 'PX', windowMs)

      const slow = slowPasswordChecks()
      const attempts = await Promise.all(Array.from({ length: 10 }, (_, i) => login('jane@example.com', 'wrong password', `10.0.7.${i + 1}`))).finally(() => slow.mockRestore())

      expect(attempts.filter(({ response }) => response.status !== 429)).toHaveLength(3)
      await expect(redis.get(`ratelimit:loginFailuresPerAccount:${accountKey('jane@example.com')}`)).resolves.toBe(String(limit))
    })

    it('does not count a login that a service error ended against the account', async () => {
      const findFirst = vi.spyOn(users, 'findFirst').mockImplementation(() => throwError(() => Object.assign(new Error('14 UNAVAILABLE'), { code: 14, details: 'No connection established' })))

      try {
        expect((await login('jane@example.com', 'wrong password', '10.0.8.1')).body.errors[0].extensions.code).toBe('INTERNAL_SERVER_ERROR')
      } finally {
        findFirst.mockRestore()
      }

      await expect(redis.get(`ratelimit:loginFailuresPerAccount:${accountKey('jane@example.com')}`)).resolves.toBe('0')
      await expect(redis.get(`ratelimit:loginFailuresPerAccountAndIp:${accountKey('jane@example.com')}:10.0.8.1`)).resolves.toBe('0')
    })

    it('does not count logins that work against the account', async () => {
      await signupAndLogin()

      for (let attempt = 0; attempt < RATE_LIMITS.loginFailuresPerAccountAndIp.limit + 1; attempt++) {
        expect((await login('jane@example.com', 'correct horse battery', '10.0.4.1')).body.errors).toBeUndefined()
      }

      expect((await login('jane@example.com', 'wrong password', '10.0.4.1')).body.errors[0].message).toBe('Unable to login')
    })

    it("clears an account's failed attempts when it logs in", async () => {
      await signupAndLogin()

      for (let round = 0; round < 2; round++) {
        for (let attempt = 0; attempt < RATE_LIMITS.loginFailuresPerAccountAndIp.limit - 1; attempt++) {
          await login('jane@example.com', 'wrong password', '10.0.9.9')
        }

        const { body } = await login('jane@example.com', 'correct horse battery', '10.0.9.9')

        expect(body.data.login.user.id).toBeDefined()
      }

      await expect(redis.get(`ratelimit:loginFailuresPerAccount:${accountKey('jane@example.com')}`)).resolves.toBeNull()
    })

    it('limits login attempts per client address', async () => {
      const { limit, windowMs } = RATE_LIMITS.loginPerIp

      // As if the address had already tried every attempt but one (each failed login checks a password, which takes time)
      await redis.set('ratelimit:loginPerIp:10.0.2.1', limit - 1, 'PX', windowMs)

      expect((await login('user@example.com', 'wrong password', '10.0.2.1')).body.errors[0].message).toBe('Unable to login')

      expectLimited(await login('another@example.com', 'wrong password', '10.0.2.1'))

      const otherAddress = await login('another@example.com', 'wrong password', '10.0.2.2')

      expect(otherAddress.body.errors[0].message).toBe('Unable to login')
    })

    it('limits signups per client address', async () => {
      const signup = (n: number, ip: string) => gql(SIGNUP, { data: { name: 'Jane', email: `jane${n}@example.com`, password: 'correct horse battery' } }, '', from(ip))

      for (let n = 0; n < RATE_LIMITS.signupPerIp.limit; n++) {
        expect((await signup(n, '10.0.3.1')).body.errors).toBeUndefined()
      }

      expectLimited(await signup(100, '10.0.3.1'))
      expect(users.rows).toHaveLength(RATE_LIMITS.signupPerIp.limit)
    })

    it('limits token refreshes per client address', async () => {
      const { cookie } = await signupAndLogin()
      const { limit, windowMs } = RATE_LIMITS.refreshPerIp

      // As if the address had already used up its refreshes
      await redis.set('ratelimit:refreshPerIp:10.0.4.1', limit, 'PX', windowMs)

      expectLimited(await gql('mutation { refreshToken { user { id } } }', {}, cookie, from('10.0.4.1')))
    })

    it('limits current-password checks per account, across updateEmail and updatePassword', async () => {
      const { cookie } = await signupAndLogin()
      const half = RATE_LIMITS.passwordCheckPerAccount.limit / 2

      for (let attempt = 0; attempt < half; attempt++) {
        await gql('mutation($data: UpdateEmailInput) { updateEmail(data: $data) { user { id } } }', { data: { email: 'new@example.com', currentPassword: 'wrong' } }, cookie, from(`10.0.6.${attempt}`))
        await gql(
          'mutation($data: UpdatePasswordInput) { updatePassword(data: $data) { user { id } } }',
          { data: { currentPassword: 'wrong', newPassword: 'new password 1', confirmPassword: 'new password 1' } },
          cookie,
          from(`10.0.7.${attempt}`)
        )
      }

      // Even with the right password
      expectLimited(
        await gql(
          'mutation($data: UpdatePasswordInput) { updatePassword(data: $data) { user { id } } }',
          { data: { currentPassword: 'correct horse battery', newPassword: 'new password 1', confirmPassword: 'new password 1' } },
          cookie
        )
      )
    })

    it('counts the address the trusted proxy forwarded', async () => {
      await login('jane@example.com', 'wrong password', '203.0.113.7, 10.0.5.1')

      await expect(redis.get('ratelimit:loginPerIp:10.0.5.1')).resolves.toBe('1')
    })
  })

  describe('users', () => {
    it('queries users with search, filters and pagination', async () => {
      const { user, cookie } = await signupAndLogin()

      const list = await gql(
        'query($q: String, $where: UserWhereInput) { users(q: $q, where: $where, first: 5, orderBy: [{ createdAt: desc }]) { edges { node { id name } } pageInfo { hasNextPage } } userCount(q: $q, where: $where) }',
        { q: 'JAN', where: { id: { equals: user.id } } },
        cookie
      )

      expect(list.body.data.users.edges).toEqual([{ node: { id: user.id, name: 'Jane' } }])
      expect(list.body.data.userCount).toBe(1)
      expect(users.calls.find(({ method }) => method === 'findMany').args[0]).toEqual({
        where: JSON.stringify({ AND: [{ name: { contains: 'JAN', mode: 'insensitive' } }, { id: { equals: user.id } }] }),
        orderBy: JSON.stringify([{ createdAt: 'desc' }]),
        take: 5
      })

      const single = await gql('query($id: ID!) { user(id: $id) { email } }', { id: user.id }, cookie)
      expect(single.body.data.user.email).toBe('jane@example.com')

      const unfiltered = await gql('{ users { edges { node { id } } } userCount }', {}, cookie)
      expect(unfiltered.body.data.userCount).toBe(1)
    })

    it('resolves the posts and comments of a user', async () => {
      const { user, cookie } = await signupAndLogin()

      await gql('mutation($data: CreatePostInput!) { createPost(data: $data) { post { id } } }', { data: { title: 'Hello', body: 'World', published: true } }, cookie)

      const { body } = await gql('query($id: ID!) { user(id: $id) { posts(q: "hello") { edges { node { title } } } comments(q: "x") { edges { node { id } } } } }', { id: user.id }, cookie)

      expect(body.data.user.posts.edges).toEqual([{ node: { title: 'Hello' } }])
      expect(body.data.user.comments.edges).toEqual([])

      const plain = await gql('query($id: ID!) { user(id: $id) { posts { edges { node { title } } } comments { edges { node { id } } } } }', { id: user.id }, cookie)
      expect(plain.body.data.user.posts.edges).toHaveLength(1)
    })

    it('updates the profile', async () => {
      const { cookie } = await signupAndLogin()

      const { body } = await gql('mutation($data: UpdateProfileInput!) { updateProfile(data: $data) { user { name age version } } }', { data: { name: 'Janet', age: 31 } }, cookie)

      expect(body.data.updateProfile.user).toEqual({ name: 'Janet', age: 31, version: 1 })
    })

    it('updates the email after checking the password', async () => {
      const { cookie } = await signupAndLogin()

      const wrong = await gql('mutation($data: UpdateEmailInput) { updateEmail(data: $data) { user { email } } }', { data: { email: 'new@example.com', currentPassword: 'nope' } }, cookie)
      expect(wrong.body.errors[0].message).toBe('Error updating email. Kindly check the email or password provided')

      const taken = await gql(
        'mutation($data: UpdateEmailInput) { updateEmail(data: $data) { user { email } } }',
        { data: { email: 'jane@example.com', currentPassword: 'correct horse battery' } },
        cookie
      )
      expect(taken.body.errors[0].message).toBe('Email taken')

      const ok = await gql(
        'mutation($data: UpdateEmailInput) { updateEmail(data: $data) { user { email } } }',
        { data: { email: 'new@example.com', currentPassword: 'correct horse battery' } },
        cookie
      )
      expect(ok.body.data.updateEmail.user.email).toBe('new@example.com')
    })

    it('updates the password after checking the current one', async () => {
      const { cookie } = await signupAndLogin()

      const mismatch = await gql(
        'mutation($data: UpdatePasswordInput) { updatePassword(data: $data) { user { id } } }',
        { data: { currentPassword: 'correct horse battery', newPassword: 'new password 1', confirmPassword: 'other' } },
        cookie
      )
      expect(mismatch.body.errors[0].message).toBe('Error updating password. Kindly check your passwords.')

      const ok = await gql(
        'mutation($data: UpdatePasswordInput) { updatePassword(data: $data) { user { id } } }',
        { data: { currentPassword: 'correct horse battery', newPassword: 'new password 1', confirmPassword: 'new password 1' } },
        cookie
      )
      expect(ok.body.data.updatePassword.user.id).toBeDefined()
    })

    it('checks the current password against the hash read for it, not the cached user', async () => {
      const { cookie } = await signupAndLogin()
      const [{ id }] = users.rows

      await gql(
        'mutation($data: UpdatePasswordInput) { updatePassword(data: $data) { user { id } } }',
        { data: { currentPassword: 'wrong', newPassword: 'new password 1', confirmPassword: 'new password 1' } },
        cookie
      )

      expect(users.calls).toContainEqual({ method: 'findFirst', args: [{ where: JSON.stringify({ id }), select: ['password'] }] })
    })

    it('deletes the account', async () => {
      const { cookie } = await signupAndLogin()

      const { body } = await gql('mutation { deleteAccount { count } }', {}, cookie)

      expect(body.data.deleteAccount.count).toBe(1)
      expect(users.rows).toHaveLength(0)
    })
  })

  describe('mails', () => {
    const SIGNUP = 'mutation($data: SignupUserInput!) { signup(data: $data) { user { id } } }'
    const LOGIN = 'mutation($data: LoginUserInput!) { login(data: $data) { user { id } } }'
    const FORGOT = 'mutation($data: ForgotPasswordInput!) { forgotPassword(data: $data) }'
    const RESET = 'mutation($data: ResetPasswordInput!) { resetPassword(data: $data) }'
    const UPDATE_PASSWORD = 'mutation($data: UpdatePasswordInput) { updatePassword(data: $data) { user { id } } }'
    const UPDATE_EMAIL = 'mutation($data: UpdateEmailInput) { updateEmail(data: $data) { user { id } } }'

    const mails = () => sentMails(mailer)

    // Mails are sent without waiting for them, so a test waits for them to go out
    const waitForMails = async (count: number) => {
      await vi.waitFor(() => expect(mails()).toHaveLength(count))

      return mails()
    }

    const login = (email: string, password: string) => gql(LOGIN, { data: { email, password } })

    /** Asks for a reset link, and returns its token. */
    const forgotPassword = async (email = 'jane@example.com') => {
      const before = mails().length
      const { body } = await gql(FORGOT, { data: { email } })

      expect(body).toEqual({ data: { forgotPassword: true } })

      const mail = (await waitForMails(before + 1))[before]

      return new URL(mail.data.resetUrl).searchParams.get('token') as string
    }

    const reset = (token: string, newPassword = 'brand new password', confirmPassword = newPassword) => gql(RESET, { data: { token, newPassword, confirmPassword } })

    it('welcomes a new user', async () => {
      await gql(SIGNUP, { data: { name: 'Jane', email: 'jane@example.com', password: 'correct horse battery' } })

      expect(await waitForMails(1)).toEqual([{ template: 'welcome', to: 'jane@example.com', data: { name: 'Jane' } }])
    })

    it('signs up while the mailer is down, and logs that the mail was not sent', async () => {
      mailer.send.mockReturnValueOnce(throwError(() => Object.assign(new Error('14 UNAVAILABLE'), { code: 14, details: 'No connection established' })))

      const { body } = await gql(SIGNUP, { data: { name: 'Jane', email: 'jane@example.com', password: 'correct horse battery' } })

      expect(body.errors).toBeUndefined()
      expect(users.rows).toHaveLength(1)
    })

    it('does not wait for the mail to be sent', async () => {
      mailer.send.mockReturnValueOnce(NEVER)

      const { body } = await gql(SIGNUP, { data: { name: 'Jane', email: 'jane@example.com', password: 'correct horse battery' } })

      expect(body.errors).toBeUndefined()
    })

    it('tells the user which parts of their profile changed', async () => {
      const { cookie } = await signupAndLogin()

      mailer.send.mockClear()
      await gql('mutation($data: UpdateProfileInput!) { updateProfile(data: $data) { user { id } } }', { data: { name: 'Janet', age: 31 } }, cookie)

      expect(await waitForMails(1)).toEqual([{ template: 'profile-updated', to: 'jane@example.com', data: { name: 'Janet', changes: ['name', 'age'] } }])
    })

    it('lists only the fields whose value changed', async () => {
      const { cookie } = await signupAndLogin()

      mailer.send.mockClear()
      await gql('mutation($data: UpdateProfileInput!) { updateProfile(data: $data) { user { id } } }', { data: { name: 'Jane', age: null } }, cookie)

      expect(await waitForMails(1)).toEqual([{ template: 'profile-updated', to: 'jane@example.com', data: { name: 'Jane', changes: ['age'] } }])
    })

    it('takes an age set on an account without one as a change, and clearing it again as none', async () => {
      await gql(SIGNUP, { data: { name: 'Jane', email: 'jane@example.com', password: 'correct horse battery' } })

      const { cookies } = await login('jane@example.com', 'correct horse battery')
      const UPDATE = 'mutation($data: UpdateProfileInput!) { updateProfile(data: $data) { user { id } } }'

      mailer.send.mockClear()
      await gql(UPDATE, { data: { age: null } }, cookieHeader(cookies))
      await gql(UPDATE, { data: { age: 31 } }, cookieHeader(cookies))

      expect(await waitForMails(1)).toEqual([{ template: 'profile-updated', to: 'jane@example.com', data: { name: 'Jane', changes: ['age'] } }])
    })

    it('sends nothing for a profile update that changes nothing', async () => {
      const { cookie } = await signupAndLogin()

      mailer.send.mockClear()

      const { body } = await gql('mutation($data: UpdateProfileInput!) { updateProfile(data: $data) { user { id } } }', { data: { name: 'Jane', age: 30 } }, cookie)

      expect(body.errors).toBeUndefined()
      await new Promise((resolve) => setTimeout(resolve, 50))
      expect(mails()).toEqual([])
    })

    it('tells both the new and the previous address of an email change', async () => {
      const { cookie } = await signupAndLogin()

      mailer.send.mockClear()
      await gql(UPDATE_EMAIL, { data: { email: 'janet@example.com', currentPassword: 'correct horse battery' } }, cookie)

      expect(await waitForMails(2)).toEqual([
        { template: 'email-changed', to: 'janet@example.com', data: { name: 'Jane' } },
        { template: 'email-changed-previous', to: 'jane@example.com', data: { name: 'Jane' } }
      ])
    })

    it('tells the user their password changed', async () => {
      const { cookie } = await signupAndLogin()

      mailer.send.mockClear()
      await gql(UPDATE_PASSWORD, { data: { currentPassword: 'correct horse battery', newPassword: 'new password 1', confirmPassword: 'new password 1' } }, cookie)

      expect(await waitForMails(1)).toEqual([{ template: 'password-changed', to: 'jane@example.com', data: { name: 'Jane' } }])
    })

    describe('forgotten password', () => {
      it('mails a reset link to the account', async () => {
        await signupAndLogin()
        mailer.send.mockClear()

        const token = await forgotPassword()

        expect(mails()).toEqual([
          {
            template: 'password-reset',
            to: 'jane@example.com',
            data: { name: 'Jane', resetUrl: `https://app.example.com/reset-password?token=${token}`, expiresInMinutes: 30 }
          }
        ])
      })

      it('answers the same for an email without an account, and sends nothing', async () => {
        const lookups = users.calls.length
        const { body } = await gql(FORGOT, { data: { email: 'nobody@example.com' } })

        expect(body).toEqual({ data: { forgotPassword: true } })
        await vi.waitFor(() => expect(users.calls.slice(lookups).filter(({ method }) => method === 'findFirst')).toHaveLength(1))
        await new Promise((resolve) => setTimeout(resolve, 50))
        expect(mails()).toEqual([])
      })

      it('answers the same while the users service is down', async () => {
        const findFirst = vi.spyOn(users, 'findFirst').mockReturnValue(throwError(() => Object.assign(new Error('14 UNAVAILABLE'), { code: 14, details: 'No connection established' })))

        try {
          const { body } = await gql(FORGOT, { data: { email: 'jane@example.com' } })

          expect(body).toEqual({ data: { forgotPassword: true } })
          await vi.waitFor(() => expect(findFirst).toHaveBeenCalled())
          expect(mails()).toEqual([])
        } finally {
          findFirst.mockRestore()
        }
      })

      it('sets a new password with the link, once, and signs out every session', async () => {
        const { cookie } = await signupAndLogin()
        const token = await forgotPassword()

        mailer.send.mockClear()

        expect((await reset(token)).body).toEqual({ data: { resetPassword: true } })
        expect(await waitForMails(1)).toEqual([{ template: 'password-changed', to: 'jane@example.com', data: { name: 'Jane' } }])

        expect((await gql('{ me { id } }', {}, cookie)).body.errors[0].message).toBe('Unauthorized')
        expect((await login('jane@example.com', 'correct horse battery')).body.errors[0].message).toBe('Unable to login')
        expect((await login('jane@example.com', 'brand new password')).body.errors).toBeUndefined()

        expect((await reset(token, 'another password')).body.errors[0]).toEqual(
          expect.objectContaining({ message: 'This password reset link is invalid or has expired.', extensions: { code: 'BAD_USER_INPUT' } })
        )
      })

      it('keeps the link usable when the passwords do not match', async () => {
        await signupAndLogin()

        const token = await forgotPassword()

        expect((await reset(token, 'brand new password', 'brand new pasword')).body.errors[0].message).toBe('Error resetting password. Kindly check your passwords.')
        expect((await reset(token)).body).toEqual({ data: { resetPassword: true } })
      })

      it('signs no one out, and keeps the link, for a new password that is too short', async () => {
        const { cookie } = await signupAndLogin()
        const token = await forgotPassword()

        expect((await reset(token, 'short', 'short')).body.errors[0].message).toBe('Password must be at least 8 characters.')
        expect((await gql('{ me { id } }', {}, cookie)).body.errors).toBeUndefined()
        expect((await reset(token)).body).toEqual({ data: { resetPassword: true } })
      })

      it('leaves no session to a login that checked the old password while the reset changed it', async () => {
        await signupAndLogin()

        const token = await forgotPassword()
        const update = users.update.bind(users)
        let racing: Awaited<ReturnType<typeof login>> | undefined

        vi.spyOn(users, 'update').mockImplementationOnce((query) =>
          from(
            (async () => {
              racing = await login('jane@example.com', 'correct horse battery')

              return lastValueFrom(update(query))
            })()
          )
        )

        expect((await reset(token)).body).toEqual({ data: { resetPassword: true } })
        expect(racing?.body.errors).toBeUndefined()
        expect((await gql('{ me { id } }', {}, cookieHeader(racing?.cookies ?? []))).body.errors[0].extensions.code).toBe('UNAUTHENTICATED')
      })

      it('keeps the link usable when the password could not be saved', async () => {
        await signupAndLogin()

        const token = await forgotPassword()

        vi.spyOn(users, 'update').mockReturnValueOnce(throwError(() => Object.assign(new Error('14 UNAVAILABLE'), { code: 14, details: 'No connection established' })))

        expect((await reset(token)).body.errors).toHaveLength(1)
        expect((await reset(token)).body).toEqual({ data: { resetPassword: true } })
        expect((await reset(token)).body.errors[0].message).toBe('This password reset link is invalid or has expired.')
        expect((await login('jane@example.com', 'brand new password')).body.errors).toBeUndefined()
      })

      it('lets the owner log in after a reset, though someone locked the account with wrong passwords', async () => {
        await signupAndLogin()

        for (let attempt = 0; attempt < RATE_LIMITS.loginFailuresPerAccountAndIp.limit; attempt++) await login('jane@example.com', 'wrong password')

        expect((await login('jane@example.com', 'correct horse battery')).response.status).toBe(429)

        await reset(await forgotPassword())

        expect((await login('jane@example.com', 'brand new password')).body.errors).toBeUndefined()
      })

      it.each([
        ['a made-up token', async () => 'made-up'],
        [
          'the token of an earlier link',
          async () => {
            const earlier = await forgotPassword()

            await forgotPassword()

            return earlier
          }
        ],
        [
          'a link of a deleted account',
          async () => {
            const token = await forgotPassword()

            users.rows.length = 0

            return token
          }
        ]
      ])('refuses %s', async (_, tokenOf) => {
        await signupAndLogin()

        const token = await tokenOf()
        const { body } = await reset(token)

        expect(body.errors[0].message).toBe('This password reset link is invalid or has expired.')
      })

      it('refuses a link sent before the password changed, to the same account', async () => {
        const { cookie } = await signupAndLogin()
        const token = await forgotPassword()

        await gql(UPDATE_PASSWORD, { data: { currentPassword: 'correct horse battery', newPassword: 'new password 1', confirmPassword: 'new password 1' } }, cookie)

        expect((await reset(token)).body.errors[0].message).toBe('This password reset link is invalid or has expired.')
      })

      it('limits reset requests per account, known or not, so that no inbox gets flooded', async () => {
        await signupAndLogin()

        for (let attempt = 0; attempt < RATE_LIMITS.forgotPasswordPerAccount.limit; attempt++) {
          expect((await gql(FORGOT, { data: { email: 'jane@example.com' } }, '', { 'x-forwarded-for': `10.0.0.${attempt}` })).body).toEqual({ data: { forgotPassword: true } })
        }

        const limited = await gql(FORGOT, { data: { email: 'JANE@example.com' } }, '', { 'x-forwarded-for': '10.0.1.1' })

        expect(limited.response.status).toBe(429)
        expect(limited.body.errors[0].extensions.code).toBe('TOO_MANY_REQUESTS')
      })

      it('limits resets per client address', async () => {
        for (let attempt = 0; attempt < RATE_LIMITS.resetPasswordPerIp.limit; attempt++) await reset('made-up')

        expect((await reset('made-up')).response.status).toBe(429)
      })
    })
  })

  describe('posts and comments', () => {
    it('creates, reads, updates and deletes posts and comments', async () => {
      const { user, cookie } = await signupAndLogin()

      const created = await gql(
        'mutation($data: CreatePostInput!) { createPost(data: $data) { post { id title author { id } } } }',
        { data: { title: 'Hello', body: 'World', published: true } },
        cookie
      )
      const post = created.body.data.createPost.post

      expect(post.author.id).toBe(user.id)

      const comment = await gql(
        'mutation($data: CreateCommentInput!) { createComment(data: $data) { comment { id text author { id } post { id } } } }',
        { data: { text: 'Nice', post: post.id } },
        cookie
      )
      const commentId = comment.body.data.createComment.comment.id

      expect(comment.body.data.createComment.comment).toEqual({ id: commentId, text: 'Nice', author: { id: user.id }, post: { id: post.id } })

      const read = await gql(
        'query($id: ID!) { post(id: $id) { title comments(q: "nice", first: 1, after: "x") { edges { node { text } } } } posts(q: "hello") { edges { node { id } } } postCount(q: "hello") myPosts(q: "hello") { edges { node { id } } } comments(q: "nice") { edges { node { id } } } commentCount(q: "nice") }',
        { id: post.id },
        cookie
      )

      expect(read.body.errors).toBeUndefined()
      expect(read.body.data.postCount).toBe(1)
      expect(read.body.data.commentCount).toBe(1)
      expect(read.body.data.myPosts.edges).toHaveLength(1)

      const unfiltered = await gql(
        'query($id: ID!) { post(id: $id) { comments { edges { node { id } } } } posts { edges { node { id } } } postCount myPosts { edges { node { id } } } comments { edges { node { id } } } commentCount }',
        { id: post.id },
        cookie
      )
      expect(unfiltered.body.data.commentCount).toBe(1)

      // A client's where input is combined with the scoping condition, so it can't widen myPosts to other authors.
      const escape = await gql('{ myPosts(where: { author: { equals: "someone-else" } }) { edges { node { id } } } }', {}, cookie)
      expect(escape.body.data.myPosts.edges).toHaveLength(0)

      const updatedPost = await gql(
        'mutation($id: ID!, $data: UpdatePostInput!) { updatePost(id: $id, data: $data) { post { title version } } }',
        { id: post.id, data: { title: 'Hello again' } },
        cookie
      )
      expect(updatedPost.body.data.updatePost.post).toEqual({ title: 'Hello again', version: 1 })

      const updatedComment = await gql(
        'mutation($id: ID!, $data: UpdateCommentInput!) { updateComment(id: $id, data: $data) { comment { text } } }',
        { id: commentId, data: { text: 'Very nice' } },
        cookie
      )
      expect(updatedComment.body.data.updateComment.comment.text).toBe('Very nice')

      const deletedComment = await gql('mutation($id: ID!) { deleteComment(id: $id) { count } }', { id: commentId }, cookie)
      expect(deletedComment.body.data.deleteComment.count).toBe(1)

      const deletedPost = await gql('mutation($id: ID!) { deletePost(id: $id) { count } }', { id: post.id }, cookie)
      expect(deletedPost.body.data.deletePost.count).toBe(1)
    })

    const createPost = async (cookie: string, title: string, published: boolean) =>
      (await gql('mutation($data: CreatePostInput!) { createPost(data: $data) { post { id } } }', { data: { title, body: 'Body', published } }, cookie)).body.data.createPost.post
    const createComment = (cookie: string, post: string, text = 'Nice') =>
      gql('mutation($data: CreateCommentInput!) { createComment(data: $data) { comment { id } } }', { data: { text, post } }, cookie)
    const setPublished = (cookie: string, id: string, published: boolean) =>
      gql('mutation($id: ID!, $data: UpdatePostInput!) { updatePost(id: $id, data: $data) { post { published } } }', { id, data: { published } }, cookie)
    const messages = (body: any) => body.errors?.map(({ message }) => message)

    it("refuses a comment on another user's draft, or on no post", async () => {
      const author = await signupAndLogin()
      const other = await signupAndLogin('rafa@example.com')
      const draft = await createPost(author.cookie, 'Draft', false)

      for (const post of [draft.id, 'no-such-post']) {
        expect(messages((await createComment(other.cookie, post)).body)).toEqual(['Post not found.'])
      }

      expect((await createComment(author.cookie, draft.id, 'Note to self')).body.errors).toBeUndefined()
      expect(comments.rows).toEqual([expect.objectContaining({ text: 'Note to self', postDraft: true, postAuthor: author.user.id })])
    })

    it('hides the comments of a post while it is a draft, but from its author, and shows them once it is published again', async () => {
      const author = await signupAndLogin()
      const other = await signupAndLogin('rafa@example.com')
      const post = await createPost(author.cookie, 'Published', true)
      await createComment(other.cookie, post.id)

      const visible = async (cookie = '') => {
        const { body } = await gql('{ comments { edges { node { text } } } commentCount }', {}, cookie)

        return { texts: body.data.comments.edges.map(({ node }) => node.text), count: body.data.commentCount }
      }
      const ofUser = async (cookie: string) => (await gql('query($id: ID!) { user(id: $id) { comments { edges { node { text } } } } }', { id: other.user.id }, cookie)).body.data.user.comments.edges

      expect((await setPublished(author.cookie, post.id, false)).body.errors).toBeUndefined()

      expect(await visible()).toEqual({ texts: [], count: 0 })
      expect(await visible(other.cookie)).toEqual({ texts: [], count: 0 })
      expect(await ofUser(other.cookie)).toEqual([])
      expect(await visible(author.cookie)).toEqual({ texts: ['Nice'], count: 1 })

      expect((await setPublished(author.cookie, post.id, true)).body.errors).toBeUndefined()
      expect(await visible()).toEqual({ texts: ['Nice'], count: 1 })
    })

    const unavailable = () => throwError(() => Object.assign(new Error('14 UNAVAILABLE'), { code: 14, details: 'No connection established' }))
    const codes = (body: any) => body.errors?.map(({ extensions }) => extensions.code)

    it('shows the comments again when the post cannot be unpublished', async () => {
      const author = await signupAndLogin()
      const other = await signupAndLogin('rafa@example.com')
      const post = await createPost(author.cookie, 'Published', true)
      await createComment(other.cookie, post.id)
      vi.spyOn(posts, 'update').mockReturnValueOnce(unavailable())

      expect(codes((await setPublished(author.cookie, post.id, false)).body)).toEqual(['INTERNAL_SERVER_ERROR'])
      expect(comments.calls.filter(({ method }) => method === 'setPostVisibility').map(({ args }) => args[0].draft)).toEqual([true, false])
      expect((await gql('{ commentCount }')).body.data.commentCount).toBe(1)
    })

    // Unpublished between createComment's look at the post and the comment's creation
    const unpublishOnCreate = () =>
      vi.spyOn(comments, 'create').mockImplementationOnce((data) => {
        posts.rows[0].published = false

        return FakeService.prototype.create.call(comments, data)
      })

    it('takes back a new comment that cannot be hidden, on a post unpublished meanwhile', async () => {
      const author = await signupAndLogin()
      const other = await signupAndLogin('rafa@example.com')
      const post = await createPost(author.cookie, 'Published', true)
      unpublishOnCreate()
      vi.spyOn(comments, 'setPostVisibility').mockReturnValueOnce(unavailable())

      expect(codes((await createComment(other.cookie, post.id)).body)).toEqual(['INTERNAL_SERVER_ERROR'])
      expect(comments.rows).toEqual([])
    })

    it('hides a new comment on a post unpublished meanwhile', async () => {
      const author = await signupAndLogin()
      const other = await signupAndLogin('rafa@example.com')
      const post = await createPost(author.cookie, 'Published', true)
      unpublishOnCreate()

      expect((await createComment(other.cookie, post.id)).body.errors).toBeUndefined()
      expect(comments.rows).toEqual([expect.objectContaining({ postDraft: true, postAuthor: author.user.id })])
      expect((await gql('{ commentCount }')).body.data.commentCount).toBe(0)
    })

    it('shows the comments again when hiding them fails part way', async () => {
      const author = await signupAndLogin()
      const other = await signupAndLogin('rafa@example.com')
      const post = await createPost(author.cookie, 'Published', true)
      await createComment(other.cookie, post.id)
      vi.spyOn(comments, 'setPostVisibility').mockImplementationOnce((visibility) => {
        FakeService.prototype.setPostVisibility.call(comments, visibility)

        return unavailable()
      })

      expect(codes((await setPublished(author.cookie, post.id, false)).body)).toEqual(['INTERNAL_SERVER_ERROR'])
      expect(posts.rows[0].published).toBe(true)
      expect((await gql('{ commentCount }')).body.data.commentCount).toBe(1)
    })

    it('hides a comment created while its post was being unpublished', async () => {
      const author = await signupAndLogin()
      const other = await signupAndLogin('rafa@example.com')
      const post = await createPost(author.cookie, 'Published', true)
      // Created between the hiding of the post's comments and the post's change, by someone who found it published
      vi.spyOn(posts, 'update').mockImplementationOnce((query, metadata) => {
        comments.rows.push({ id: 'meanwhile', text: 'Meanwhile', post: post.id, author: other.user.id, postDraft: false, postAuthor: author.user.id, version: 0 })

        return FakeService.prototype.update.call(posts, query, metadata)
      })

      expect((await setPublished(author.cookie, post.id, false)).body.errors).toBeUndefined()
      expect((await gql('{ commentCount }')).body.data.commentCount).toBe(0)
    })

    it('takes back a new comment on a post deleted meanwhile', async () => {
      const author = await signupAndLogin()
      const other = await signupAndLogin('rafa@example.com')
      const post = await createPost(author.cookie, 'Published', true)
      vi.spyOn(comments, 'create').mockImplementationOnce((data) => {
        posts.rows.length = 0

        return FakeService.prototype.create.call(comments, data)
      })

      expect(messages((await createComment(other.cookie, post.id)).body)).toEqual(['Post not found.'])
      expect(comments.rows).toEqual([])
    })

    it('takes back a new comment when its post cannot be read again', async () => {
      const author = await signupAndLogin()
      const other = await signupAndLogin('rafa@example.com')
      const post = await createPost(author.cookie, 'Published', true)
      vi.spyOn(posts, 'findUnique')
        .mockImplementationOnce((query) => FakeService.prototype.findUnique.call(posts, query))
        .mockReturnValueOnce(unavailable())

      expect(codes((await createComment(other.cookie, post.id)).body)).toEqual(['INTERNAL_SERVER_ERROR'])
      expect(comments.rows).toEqual([])
    })

    it('shows a new comment on a draft published meanwhile', async () => {
      const author = await signupAndLogin()
      const draft = await createPost(author.cookie, 'Draft', false)
      vi.spyOn(comments, 'create').mockImplementationOnce((data) => {
        posts.rows[0].published = true

        return FakeService.prototype.create.call(comments, data)
      })

      expect((await createComment(author.cookie, draft.id, 'First')).body.errors).toBeUndefined()
      expect((await gql('{ commentCount }')).body.data.commentCount).toBe(1)
    })

    it("does not hide the comments of another user's post", async () => {
      const author = await signupAndLogin()
      const other = await signupAndLogin('rafa@example.com')
      const post = await createPost(author.cookie, 'Published', true)
      await createComment(other.cookie, post.id)

      expect((await setPublished(other.cookie, post.id, false)).body.errors).toBeDefined()
      expect(comments.calls.filter(({ method }) => method === 'setPostVisibility')).toEqual([])
      expect((await gql('{ commentCount }')).body.data.commentCount).toBe(1)
    })

    it('deletes the comments of a deleted post', async () => {
      const author = await signupAndLogin()
      const other = await signupAndLogin('rafa@example.com')
      const post = await createPost(author.cookie, 'Short lived', true)
      await createComment(other.cookie, post.id)

      await gql('mutation($id: ID!) { deletePost(id: $id) { count } }', { id: post.id }, author.cookie)

      expect(comments.rows).toEqual([])
    })

    it('deletes everything an account wrote with it, and the comments others left on its posts', async () => {
      const author = await signupAndLogin()
      const other = await signupAndLogin('rafa@example.com')
      const mine = await createPost(author.cookie, 'Mine', true)
      const theirs = await createPost(other.cookie, 'Theirs', true)
      await createComment(other.cookie, mine.id, 'On mine')
      await createComment(author.cookie, theirs.id, 'On theirs')
      await createComment(other.cookie, theirs.id, 'Kept')

      const deleted = await gql('mutation { deleteAccount { count } }', {}, author.cookie)

      expect(deleted.body.data.deleteAccount.count).toBe(1)
      expect(deleted.cookies.some((cookie) => cookie.startsWith('access-token=;'))).toBe(true)
      expect(posts.rows.map(({ title }) => title)).toEqual(['Theirs'])
      expect(comments.rows.map(({ text }) => text)).toEqual(['Kept'])
      expect(users.rows.map(({ email }) => email)).toEqual(['rafa@example.com'])
    })

    describe('input limits', () => {
      it.each([
        ['an empty title', { title: '', body: 'Body', published: true }, 'title must be 1 to 200 characters.'],
        ['a title that is too long', { title: 'a'.repeat(201), body: 'Body', published: true }, 'title must be 1 to 200 characters.'],
        ['a body that is too long', { title: 'Title', body: 'a'.repeat(20001), published: true }, 'body must be at most 20000 characters.']
      ])('refuses a post with %s', async (_, data, message) => {
        const { cookie } = await signupAndLogin()

        expect(messages((await gql('mutation($data: CreatePostInput!) { createPost(data: $data) { post { id } } }', { data }, cookie)).body)).toEqual([message])
        expect(posts.rows).toEqual([])
      })

      it.each([
        ['an empty comment', ''],
        ['a comment that is too long', 'a'.repeat(2001)]
      ])('refuses %s', async (_, text) => {
        const { cookie } = await signupAndLogin()

        expect(messages((await createComment(cookie, 'any', text)).body)).toEqual(['text must be 1 to 2000 characters.'])
      })

      it.each([
        ['a password over 72 bytes', { name: 'Jane', password: 'é'.repeat(37) }, 'Password must be at most 72 bytes.'],
        ['an empty name', { name: '', password: 'correct horse battery' }, 'name must be 1 to 100 characters.'],
        ['a name that is too long', { name: 'a'.repeat(101), password: 'correct horse battery' }, 'name must be 1 to 100 characters.'],
        ['an age over 150', { name: 'Jane', password: 'correct horse battery', age: 151 }, 'age must be at most 150.']
      ])('refuses a signup with %s', async (_, fields, message) => {
        const { body } = await gql('mutation($data: SignupUserInput!) { signup(data: $data) { user { id } } }', { data: { email: 'jane@example.com', ...fields } })

        expect(messages(body)).toEqual([message])
        expect(users.rows).toEqual([])
      })
    })
  })

  describe('privacy', () => {
    const now = new Date().toISOString()
    const seed = (service: FakeService, row: Record<string, any>) => service.rows.push({ createdAt: now, updatedAt: now, version: 0, ...row })

    let me: { id: string }
    let cookie: string

    beforeEach(async () => {
      ;({ user: me, cookie } = await signupAndLogin())

      seed(users, { id: 'u1', name: 'Rafa', email: 'rafa@example.com' })
      seed(posts, { id: 'mine', title: 'My draft', body: 'Body', published: false, author: me.id })
      seed(posts, { id: 'theirs', title: 'Their draft', body: 'Body', published: false, author: 'u1' })
      seed(posts, { id: 'public', title: 'Published', body: 'Body', published: true, author: 'u1' })
    })

    it("shows a user's email only to themselves", async () => {
      const { body } = await gql(
        'query($id: ID!, $self: ID!) { other: user(id: $id) { email } self: user(id: $self) { email } users { edges { node { id email } } } }',
        { id: 'u1', self: me.id },
        cookie
      )

      expect(body.errors).toBeUndefined()
      expect(body.data.other.email).toBeNull()
      expect(body.data.self.email).toBe('jane@example.com')
      expect(body.data.users.edges.map(({ node }) => [node.id, node.email])).toEqual(
        expect.arrayContaining([
          ['u1', null],
          [me.id, 'jane@example.com']
        ])
      )
    })

    it.each([
      ['filter', 'users(where: { email: { equals: "rafa@example.com" } }) { edges { node { id } } }'],
      ['sort', 'users(orderBy: [{ email: asc }]) { edges { node { id } } }']
    ])('cannot %s users by email', async (_, field) => {
      const { body } = await gql(`{ ${field} }`, {}, cookie)

      expect(body.errors[0].extensions.code).toBe('GRAPHQL_VALIDATION_FAILED')
    })

    it('shows a draft only to its author', async () => {
      const QUERY = '{ posts { edges { node { id } } } postCount }'
      const signedIn = await gql(QUERY, {}, cookie)
      const anonymous = await gql(QUERY)

      expect(signedIn.body.data.posts.edges.map(({ node }) => node.id).sort()).toEqual(['mine', 'public'])
      expect(signedIn.body.data.postCount).toBe(2)
      expect(anonymous.body.data.posts.edges.map(({ node }) => node.id)).toEqual(['public'])
      expect(anonymous.body.data.postCount).toBe(1)

      const theirs = await gql('{ user(id: "u1") { posts { edges { node { id } } } } me { posts { edges { node { id } } } } }', {}, cookie)

      expect(theirs.body.data.user.posts.edges.map(({ node }) => node.id)).toEqual(['public'])
      expect(theirs.body.data.me.posts.edges.map(({ node }) => node.id)).toEqual(['mine'])

      const POST = 'query($id: ID!) { post(id: $id) { id } }'

      expect((await gql(POST, { id: 'mine' }, cookie)).body.data.post.id).toBe('mine')
      expect((await gql(POST, { id: 'mine' })).body.errors[0].extensions.code).toBe('NOT_FOUND')
      expect((await gql(POST, { id: 'theirs' }, cookie)).body.errors[0].extensions.code).toBe('NOT_FOUND')
      expect((await gql(POST, { id: 'public' })).body.data.post.id).toBe('public')
    })

    it('shows a draft with no author to no one', async () => {
      seed(posts, { id: 'orphan', title: 'Orphan draft', body: 'Body', published: false })

      const POST = 'query($id: ID!) { post(id: $id) { id } }'

      expect((await gql(POST, { id: 'orphan' })).body.errors[0].extensions.code).toBe('NOT_FOUND')
      expect((await gql(POST, { id: 'orphan' }, cookie)).body.errors[0].extensions.code).toBe('NOT_FOUND')
    })

    it('asks a client with an access token that no longer works to refresh, rather than show it less', async () => {
      const { body } = await gql('{ posts { edges { node { id } } } }', {}, 'access-token=expired')

      expect(body.errors[0].extensions.code).toBe('UNAUTHENTICATED')
    })
  })

  describe('batching (DataLoader)', () => {
    const now = new Date().toISOString()
    const seed = (service: FakeService, row: Record<string, any>) => service.rows.push({ createdAt: now, updatedAt: now, version: 0, ...row })
    const callsTo = (service: FakeService, method: string) => service.calls.filter((call) => call.method === method)

    let me: { id: string }
    let cookie: string

    // Signed in, then with users, posts and comments of others, and no calls to the services yet
    beforeEach(async () => {
      ;({ user: me, cookie } = await signupAndLogin())

      for (const id of ['u1', 'u2', 'u3']) seed(users, { id, name: `User ${id}`, email: `${id}@example.com` })
      for (let index = 1; index <= 6; index++) seed(posts, { id: `p${index}`, title: `Post ${index}`, body: 'Body', published: true, author: `u${(index % 3) + 1}` })
      for (let index = 1; index <= 6; index++) seed(comments, { id: `c${index}`, text: `Comment ${index}`, post: `p${index}`, author: `u${(index % 2) + 1}` })

      for (const service of [users, posts, comments]) service.calls.length = 0
    })

    it('loads the authors of a page of posts with one call to the users service', async () => {
      const { body } = await gql('{ posts { edges { node { id author { id name } } } } }', {}, cookie)

      expect(body.errors).toBeUndefined()
      expect(body.data.posts.edges.map(({ node }) => [node.id, node.author.id])).toEqual([
        ['p1', 'u2'],
        ['p2', 'u3'],
        ['p3', 'u1'],
        ['p4', 'u2'],
        ['p5', 'u3'],
        ['p6', 'u1']
      ])
      // Only the signed-in user, by their access token: posts shows them their own drafts too
      expect(callsTo(users, 'findUnique').map(({ args }) => args[0])).toEqual([{ id: me.id }])
      expect(callsTo(users, 'findMany').map(({ args }) => args[0])).toEqual([{ where: JSON.stringify({ id: { in: ['u2', 'u3', 'u1'] } }), take: 3 }])
    })

    it('loads the posts and authors of a page of comments with one call to each service', async () => {
      const { body } = await gql('{ comments { edges { node { id post { id title author { id } } author { name } } } } }', {}, cookie)

      expect(body.errors).toBeUndefined()
      expect(body.data.comments.edges[0].node).toEqual({ id: 'c1', post: { id: 'p1', title: 'Post 1', author: { id: 'u2' } }, author: { name: 'User u2' } })
      expect(callsTo(posts, 'findUnique')).toHaveLength(0)
      expect(callsTo(posts, 'findMany')).toHaveLength(1)
      // The authors of the comments, then those of their posts, which only load once the posts have
      expect(callsTo(users, 'findMany')).toHaveLength(2)
      // Only the signed-in user, by their access token: comments shows them the comments on their own drafts too
      expect(callsTo(users, 'findUnique').map(({ args }) => args[0])).toEqual([{ id: me.id }])
    })

    it('loads a page of posts and comments for each of a page of users with one call to each service', async () => {
      const { body } = await gql('{ users(q: "user") { edges { node { id posts(first: 1, orderBy: [{ title: desc }]) { edges { node { id } } } comments { edges { node { id } } } } } } }', {}, cookie)

      expect(body.errors).toBeUndefined()
      expect(body.data.users.edges.map(({ node }) => [node.id, node.posts.edges.map((edge) => edge.node.id), node.comments.edges.map((edge) => edge.node.id)])).toEqual([
        ['u1', ['p3'], ['c2', 'c4', 'c6']],
        ['u2', ['p1'], ['c1', 'c3', 'c5']],
        ['u3', ['p2'], []]
      ])
      expect(callsTo(posts, 'findMany')).toHaveLength(0)
      expect(callsTo(posts, 'findManyBatch').map(({ args }) => args[0])).toEqual([
        { query: { where: JSON.stringify(visibleTo(me)), orderBy: JSON.stringify([{ title: 'desc' }]), take: 1 }, field: 'author', values: ['u1', 'u2', 'u3'] }
      ])
      expect(callsTo(comments, 'findManyBatch')).toHaveLength(1)
    })

    it('batches fields with different arguments apart', async () => {
      const { body } = await gql('{ users(q: "user") { edges { node { all: posts { edges { node { id } } } found: posts(q: "post 4") { edges { node { id } } } } } } }', {}, cookie)

      expect(body.errors).toBeUndefined()
      expect(body.data.users.edges.map(({ node }) => node.found.edges)).toEqual([[], [{ node: { id: 'p4' } }], []])
      expect(callsTo(posts, 'findManyBatch').map(({ args }) => args[0].query.where)).toEqual([
        JSON.stringify(visibleTo(me)),
        JSON.stringify({ AND: [visibleTo(me), { title: { contains: 'post 4', mode: 'insensitive' } }] })
      ])
    })

    it('fails only the fields of records that do not exist', async () => {
      seed(posts, { id: 'p7', title: 'Orphan', body: 'Body', published: true, author: 'deleted-user' })

      // Both authors load in one batch
      const { body } = await gql(
        '{ found: posts(where: { id: { equals: "p1" } }) { edges { node { author { id } } } } orphan: posts(where: { id: { equals: "p7" } }) { edges { node { author { id } } } } }',
        {},
        cookie
      )

      expect(body.errors).toEqual([expect.objectContaining({ message: 'Record not found.', path: ['orphan', 'edges', 0, 'node', 'author'], extensions: { code: 'NOT_FOUND' } })])
      expect(body.data).toEqual({ found: { edges: [{ node: { author: { id: 'u2' } } }] }, orphan: null })
      expect(callsTo(users, 'findMany')).toHaveLength(1)
    })

    it('rejects a page size over the limit before calling a service', async () => {
      const { body } = await gql('{ users(q: "user") { edges { node { posts(first: 101) { edges { node { id } } } } } } }', {}, cookie)

      expect(body.errors[0]).toMatchObject({ message: 'first and last must be between 1 and 100.', extensions: { code: 'BAD_USER_INPUT' } })
      expect(callsTo(posts, 'findManyBatch')).toHaveLength(0)
    })

    it('loads afresh for each root field of a mutation', async () => {
      seed(posts, { id: 'mine', title: 'Before', body: 'Body', published: true, author: me.id })

      const { body } = await gql(
        `mutation {
          first: createComment(data: { text: "One", post: "mine" }) { comment { post { title } } }
          rename: updatePost(id: "mine", data: { title: "After" }) { post { title } }
          second: createComment(data: { text: "Two", post: "mine" }) { comment { post { title } } }
        }`,
        {},
        cookie
      )

      expect(body.errors).toBeUndefined()
      expect(body.data.first.comment.post.title).toBe('Before')
      expect(body.data.second.comment.post.title).toBe('After')
    })
  })

  describe('subscriptions', () => {
    let client: Client

    afterEach(async () => {
      await client?.dispose()
    })

    const next = (query: string, variables: Record<string, any> = {}) =>
      new Promise<any>((resolve, reject) => {
        const unsubscribe = client.subscribe(
          { query, variables },
          {
            next: (value) => {
              unsubscribe()
              resolve(value)
            },
            error: reject,
            complete: () => undefined
          }
        )
      })

    it('publishes new published posts, never drafts, and the comments of the subscribed post', async () => {
      const { cookie } = await signupAndLogin()

      client = createClient({ url: url.replace('http', 'ws'), webSocketImpl: WebSocket, lazy: false })

      const postAdded = next('subscription { postAdded { title } }')

      await new Promise((resolve) => setTimeout(resolve, 100))

      await gql('mutation($data: CreatePostInput!) { createPost(data: $data) { post { id } } }', { data: { title: 'Draft', body: 'Secret', published: false } }, cookie)
      const created = await gql('mutation($data: CreatePostInput!) { createPost(data: $data) { post { id } } }', { data: { title: 'Live', body: 'Post', published: true } }, cookie)
      const postId = created.body.data.createPost.post.id

      await expect(postAdded).resolves.toEqual({ data: { postAdded: { title: 'Live' } } })

      const commentAdded = next('subscription($post: ID!) { commentAdded(post: $post) { text } }', { post: postId })

      await new Promise((resolve) => setTimeout(resolve, 100))

      await gql('mutation($data: CreateCommentInput!) { createComment(data: $data) { comment { id } } }', { data: { text: 'Elsewhere', post: 'another-post' } }, cookie)
      await gql('mutation($data: CreateCommentInput!) { createComment(data: $data) { comment { id } } }', { data: { text: 'Here', post: postId } }, cookie)

      await expect(commentAdded).resolves.toEqual({ data: { commentAdded: { text: 'Here' } } })
    })

    it('loads afresh for each event', async () => {
      const { user, cookie } = await signupAndLogin()

      client = createClient({ url: url.replace('http', 'ws'), webSocketImpl: WebSocket, lazy: false })

      const events: any[] = []
      const received = new Promise<void>((resolve, reject) => {
        const unsubscribe = client.subscribe(
          { query: 'subscription { postAdded { title author { name } } }' },
          {
            next: (value) => {
              events.push(value)

              if (events.length === 2) {
                unsubscribe()
                resolve()
              }
            },
            error: reject,
            complete: () => undefined
          }
        )
      })

      await new Promise((resolve) => setTimeout(resolve, 100))

      const create = (title: string) => gql('mutation($data: CreatePostInput!) { createPost(data: $data) { post { id } } }', { data: { title, body: 'Post', published: true } }, cookie)

      await create('One')
      await new Promise((resolve) => setTimeout(resolve, 100))
      users.rows.find((row) => row.id === user.id).name = 'Janet'
      await create('Two')
      await received

      expect(events).toEqual([{ data: { postAdded: { title: 'One', author: { name: 'Jane' } } } }, { data: { postAdded: { title: 'Two', author: { name: 'Janet' } } } }])
    })

    it('announces a post when it is published, never while it is a draft', async () => {
      const { cookie } = await signupAndLogin()

      client = createClient({ url: url.replace('http', 'ws'), webSocketImpl: WebSocket, lazy: false })

      const titles: string[] = []
      const received = new Promise<void>((resolve, reject) => {
        const unsubscribe = client.subscribe(
          { query: 'subscription { postAdded { title } }' },
          {
            next: ({ data }: any) => {
              titles.push(data.postAdded.title)

              if (data.postAdded.title === 'Last') {
                unsubscribe()
                resolve()
              }
            },
            error: reject,
            complete: () => undefined
          }
        )
      })

      await new Promise((resolve) => setTimeout(resolve, 100))

      const create = async (title: string, published: boolean) =>
        (await gql('mutation($data: CreatePostInput!) { createPost(data: $data) { post { id } } }', { data: { title, body: 'Post', published } }, cookie)).body.data.createPost.post.id
      const update = (id: string, data: Record<string, unknown>) => gql('mutation($id: ID!, $data: UpdatePostInput!) { updatePost(id: $id, data: $data) { post { id } } }', { id, data }, cookie)

      const draft = await create('Draft', false)

      await update(draft, { title: 'Still a draft' })
      await update(draft, { published: false })
      await update(draft, { title: 'Published', published: true })
      // Already public: saving it as published again is not a new post
      await update(draft, { published: true })

      const unpublished = await create('Withdrawn', true)

      await update(unpublished, { published: false })
      await update(unpublished, { title: 'Republished', published: true })

      await create('Last', true)
      await received

      expect(titles).toEqual(['Published', 'Withdrawn', 'Republished', 'Last'])
    })

    it('announces a published draft once, even when its comments cannot be shown at first', async () => {
      const { cookie } = await signupAndLogin()

      client = createClient({ url: url.replace('http', 'ws'), webSocketImpl: WebSocket, lazy: false })

      const titles: string[] = []
      const received = new Promise<void>((resolve, reject) => {
        const unsubscribe = client.subscribe(
          { query: 'subscription { postAdded { title } }' },
          {
            next: ({ data }: any) => {
              titles.push(data.postAdded.title)

              if (data.postAdded.title === 'Last') {
                unsubscribe()
                resolve()
              }
            },
            error: reject,
            complete: () => undefined
          }
        )
      })

      await new Promise((resolve) => setTimeout(resolve, 100))

      const create = async (title: string, published: boolean) =>
        (await gql('mutation($data: CreatePostInput!) { createPost(data: $data) { post { id } } }', { data: { title, body: 'Post', published } }, cookie)).body.data.createPost.post.id
      const update = (id: string, data: Record<string, unknown>) => gql('mutation($id: ID!, $data: UpdatePostInput!) { updatePost(id: $id, data: $data) { post { id } } }', { id, data }, cookie)

      const draft = await create('Draft', false)
      vi.spyOn(comments, 'setPostVisibility').mockReturnValueOnce(throwError(() => Object.assign(new Error('14 UNAVAILABLE'), { code: 14, details: 'No connection established' })))

      // The client retries the failed update: the post is published by then
      expect((await update(draft, { title: 'Published', published: true })).body.errors).toBeDefined()
      expect((await update(draft, { published: true })).body.errors).toBeUndefined()

      await create('Last', true)
      await received

      expect(titles).toEqual(['Published', 'Last'])
    })

    it('answers queries over the socket too', async () => {
      client = createClient({ url: url.replace('http', 'ws'), webSocketImpl: WebSocket })

      await expect(next('{ postCount }')).resolves.toEqual({ data: { postCount: 0 } })
    })

    // A browser sends the page's origin, and its cookies, with the handshake
    const fromOrigin = (origin: string) =>
      class extends WebSocket {
        constructor(address: string, protocols?: string | string[]) {
          super(address, protocols, { origin })
        }
      }

    it.each([ALLOWED_ORIGIN, 'own'])('accepts a socket from a page on %s', async (origin) => {
      client = createClient({ url: url.replace('http', 'ws'), webSocketImpl: fromOrigin(origin === 'own' ? url.replace(/\/$/, '') : origin) })

      await expect(next('{ postCount }')).resolves.toEqual({ data: { postCount: 0 } })
    })

    it('refuses a socket from a page on another origin', async () => {
      const closed = new Promise<number>((resolve) => {
        client = createClient({ url: url.replace('http', 'ws'), webSocketImpl: fromOrigin('https://evil.example'), retryAttempts: 0, on: { closed: (event: any) => resolve(event.code) } })
      })

      await expect(next('{ postCount }')).rejects.toBeDefined()
      await expect(closed).resolves.toBe(1006)
    })

    it('refuses an invalid subscription', async () => {
      client = createClient({ url: url.replace('http', 'ws'), webSocketImpl: WebSocket })

      await expect(next('subscription { nope }')).rejects.toEqual([expect.objectContaining({ message: 'Cannot query field "nope" on type "Subscription".' })])
    })
  })
})
