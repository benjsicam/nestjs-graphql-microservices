import { AddressInfo } from 'net'

import { FastifyAdapter, NestFastifyApplication } from '@nestjs/platform-fastify'
import { Test } from '@nestjs/testing'
import { PubSub } from 'graphql-subscriptions'
import { createClient, Client } from 'graphql-ws'
import { fastifyCookie } from '@fastify/cookie'
import WebSocket from 'ws'
import { of, throwError } from 'rxjs'

import { AppModule } from './app.module'
import { HEALTH_CLIENTS } from './health/health.controller'
import { FakeService, fakeClient } from './testing/fake-backend'

describe('API gateway (end to end)', () => {
  let app: NestFastifyApplication
  let url: string
  let users: FakeService
  let posts: FakeService
  let comments: FakeService
  let health: Record<string, jest.Mock>

  const gql = async (query: string, variables: Record<string, any> = {}, cookie = '') => {
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'apollo-require-preflight': 'true', cookie },
      body: JSON.stringify({ query, variables })
    })

    const body: any = await response.json()

    return { body, cookies: response.headers.getSetCookie() }
  }

  const cookieHeader = (cookies: string[]) => cookies.map((cookie) => cookie.split(';')[0]).join('; ')

  const signupAndLogin = async (email = 'jane@example.com', password = 'correct horse battery') => {
    await gql('mutation($data: SignupUserInput!) { signup(data: $data) { user { id } } }', { data: { name: 'Jane', email, password, age: 30 } })

    const { body, cookies } = await gql('mutation($data: LoginUserInput!) { login(data: $data) { user { id email } } }', { data: { email, password } })

    return { user: body.data.login.user, cookie: cookieHeader(cookies), cookies }
  }

  beforeAll(async () => {
    Object.assign(process.env, {
      NODE_ENV: 'test',
      JWT_ACCESSTOKEN_SECRET: 'access-secret',
      JWT_REFRESHTOKEN_SECRET: 'refresh-secret',
      JWT_ISSUER: 'application',
      JWT_AUDIENCE: 'public',
      USERS_SVC_URL: 'localhost:1',
      POSTS_SVC_URL: 'localhost:2',
      COMMENTS_SVC_URL: 'localhost:3',
      MAILER_SVC_URL: 'localhost:4'
    })

    users = new FakeService()
    posts = new FakeService()
    comments = new FakeService()
    health = { users: jest.fn(), posts: jest.fn() }

    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider('UsersServiceClient')
      .useValue(fakeClient(users))
      .overrideProvider('PostsServiceClient')
      .useValue(fakeClient(posts))
      .overrideProvider('CommentsServiceClient')
      .useValue(fakeClient(comments))
      .overrideProvider('PubSubService')
      .useValue(new PubSub())
      .overrideProvider(HEALTH_CLIENTS)
      .useValue({ users: fakeClient({ check: health.users }), posts: fakeClient({ check: health.posts }) })
      .compile()

    app = moduleRef.createNestApplication<NestFastifyApplication>(new FastifyAdapter(), { logger: false })
    app.enableCors({ origin: '*', methods: 'GET,HEAD,PUT,PATCH,POST,DELETE', credentials: true })
    await app.register(fastifyCookie)
    await app.listen(0, '127.0.0.1')

    url = `http://127.0.0.1:${(app.getHttpServer().address() as AddressInfo).port}/`
  })

  afterAll(async () => {
    await app.close()
  })

  beforeEach(() => {
    users.rows.length = 0
    posts.rows.length = 0
    comments.rows.length = 0
  })

  describe('health endpoints', () => {
    it('answers liveness', async () => {
      const response = await fetch(`${url}healthz`)

      expect(response.status).toBe(200)
      await expect(response.json()).resolves.toEqual({ status: 'ok' })
    })

    it('is ready when every backend is serving', async () => {
      health.users.mockReturnValue(of({ status: 'SERVING' }))
      health.posts.mockReturnValue(of({ status: 'SERVING' }))

      const response = await fetch(`${url}readyz`)

      expect(response.status).toBe(200)
      await expect(response.json()).resolves.toEqual({ status: 'ok', services: { users: 'SERVING', posts: 'SERVING' } })
    })

    it('is not ready when a backend is down', async () => {
      health.users.mockReturnValue(of({ status: 'NOT_SERVING' }))
      health.posts.mockReturnValue(throwError(() => new Error('14 UNAVAILABLE')))

      const response = await fetch(`${url}readyz`)

      expect(response.status).toBe(503)
      await expect(response.json()).resolves.toEqual({ status: 'error', services: { users: 'NOT_SERVING', posts: 'UNREACHABLE' } })
    })
  })

  describe('CSRF prevention', () => {
    it.each([
      ['a form POST', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: 'query=mutation%20%7B%20logout%20%7D' }],
      ['a text/plain POST', { method: 'POST', headers: { 'content-type': 'text/plain' }, body: JSON.stringify({ query: 'mutation { logout }' }) }],
      ['a GET without a preflight header', { method: 'GET' }]
    ])('refuses %s', async (_, init: RequestInit) => {
      const response = await fetch(init.method === 'GET' ? `${url}?query=%7B%20postCount%20%7D` : url, init)

      expect(response.status).toBe(403)
      expect(response.headers.getSetCookie()).toEqual([])
      await expect(response.json()).resolves.toEqual({ errors: [{ message: 'Required CSRF header(s) not present' }] })
    })

    it.each(['apollo-require-preflight', 'mercurius-require-preflight', 'x-graphql-yoga-csrf'])('answers a GET that carries %s', async (header) => {
      const response = await fetch(`${url}?query=%7B%20postCount%20%7D`, { headers: { [header]: 'true' } })

      await expect(response.json()).resolves.toEqual({ data: { postCount: 0 } })
    })

    // The application's CORS policy applies, not Yoga's default, which would let any site read responses with the
    // user's cookies
    it('does not allow other origins to send credentials', async () => {
      const response = await fetch(url, {
        method: 'POST',
        headers: { 'content-type': 'application/json', origin: 'https://elsewhere.example' },
        body: JSON.stringify({ query: '{ postCount }' })
      })

      expect(response.headers.get('access-control-allow-origin')).toBe('*')
    })
  })

  describe('GraphiQL', () => {
    it('is served on /graphiql, with subscriptions over WebSocket', async () => {
      const response = await fetch(`${url}graphiql`)

      expect(response.status).toBe(200)
      expect(response.headers.get('content-type')).toBe('text/html; charset=utf-8')
      await expect(response.text()).resolves.toContain('"subscriptionsProtocol":"WS"')
    })
  })

  describe('auth', () => {
    it('signs up, logs in, reads the profile and logs out', async () => {
      const { user, cookie, cookies } = await signupAndLogin()

      expect(cookies.map((value) => value.split('=')[0])).toEqual(['access-token', 'refresh-token'])
      // Same Set-Cookie attributes, in the same order, as Express's res.cookie() produced
      expect(cookies[0]).toMatch(/^access-token=[\w.-]+; Max-Age=1800; Path=\/; Expires=[^;]+ GMT; HttpOnly$/)
      expect(cookies[1]).toMatch(/^refresh-token=[\w.-]+; Max-Age=172800; Path=\/; Expires=[^;]+ GMT; HttpOnly$/)
      expect(users.rows[0].password).not.toBe('correct horse battery')

      const me = await gql('{ me { id name email age createdAt } }', {}, cookie)
      expect(me.body.data.me).toEqual(expect.objectContaining({ id: user.id, name: 'Jane', email: 'jane@example.com', age: 30 }))

      const logout = await gql('mutation { logout }', {}, cookie)
      expect(logout.body.data.logout).toBe(true)
      expect(logout.cookies).toEqual([
        expect.stringMatching(/^access-token=; Max-Age=0; Path=\/; Expires=[^;]+ GMT; HttpOnly$/),
        expect.stringMatching(/^refresh-token=; Max-Age=0; Path=\/; Expires=[^;]+ GMT; HttpOnly$/)
      ])
    })

    it('refreshes tokens with the refresh cookie', async () => {
      const { user, cookie } = await signupAndLogin()

      const { body, cookies } = await gql('mutation { refreshToken { user { id } } }', {}, cookie)

      expect(body.data.refreshToken.user.id).toBe(user.id)
      expect(cookies).toHaveLength(2)
    })

    it('rejects a duplicate email', async () => {
      await signupAndLogin()

      const { body } = await gql('mutation($data: SignupUserInput!) { signup(data: $data) { user { id } } }', { data: { name: 'Jane', email: 'jane@example.com', password: 'another password' } })

      expect(body.errors[0].message).toBe('Email taken')
    })

    it.each([
      ['unknown email', 'nobody@example.com', 'whatever password'],
      ['wrong password', 'jane@example.com', 'wrong password']
    ])('rejects a login with an %s', async (_, email, password) => {
      await signupAndLogin()

      users.findFirst = jest.fn().mockImplementation((query) => (JSON.parse(query.where).email === 'jane@example.com' ? of(users.rows[0]) : of({})))

      const { body } = await gql('mutation($data: LoginUserInput!) { login(data: $data) { user { id } } }', { data: { email, password } })

      expect(body.errors[0].message).toBe('Unable to login')

      users.findFirst = FakeService.prototype.findFirst.bind(users)
    })

    it('rejects anonymous calls to protected fields', async () => {
      const { body } = await gql('{ me { id } }')

      expect(body.errors[0].message).toBe('Unauthorized')
    })
  })

  describe('users', () => {
    it('queries users with search, filters and pagination', async () => {
      const { user, cookie } = await signupAndLogin()

      const list = await gql(
        'query($q: String, $where: UserWhereInput) { users(q: $q, where: $where, first: 5, orderBy: [{ createdAt: desc }]) { edges { node { id name } } pageInfo { hasNextPage } } userCount(q: $q, where: $where) }',
        { q: 'JAN', where: { email: { equals: 'jane@example.com' } } },
        cookie
      )

      expect(list.body.data.users.edges).toEqual([{ node: { id: user.id, name: 'Jane' } }])
      expect(list.body.data.userCount).toBe(1)
      expect(users.calls.find(({ method }) => method === 'findMany').args[0]).toEqual({
        where: JSON.stringify({ AND: [{ name: { contains: 'JAN', mode: 'insensitive' } }, { email: { equals: 'jane@example.com' } }] }),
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

    it('deletes the account', async () => {
      const { cookie } = await signupAndLogin()

      const { body } = await gql('mutation { deleteAccount { count } }', {}, cookie)

      expect(body.data.deleteAccount.count).toBe(1)
      expect(users.rows).toHaveLength(0)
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

    it('publishes new posts and the comments of the subscribed post', async () => {
      const { cookie } = await signupAndLogin()

      client = createClient({ url: url.replace('http', 'ws'), webSocketImpl: WebSocket, lazy: false })

      const postAdded = next('subscription { postAdded { title } }')

      await new Promise((resolve) => setTimeout(resolve, 100))

      const created = await gql('mutation($data: CreatePostInput!) { createPost(data: $data) { post { id } } }', { data: { title: 'Live', body: 'Post', published: true } }, cookie)
      const postId = created.body.data.createPost.post.id

      await expect(postAdded).resolves.toEqual({ data: { postAdded: { title: 'Live' } } })

      const commentAdded = next('subscription($post: ID!) { commentAdded(post: $post) { text } }', { post: postId })

      await new Promise((resolve) => setTimeout(resolve, 100))

      await gql('mutation($data: CreateCommentInput!) { createComment(data: $data) { comment { id } } }', { data: { text: 'Elsewhere', post: 'another-post' } }, cookie)
      await gql('mutation($data: CreateCommentInput!) { createComment(data: $data) { comment { id } } }', { data: { text: 'Here', post: postId } }, cookie)

      await expect(commentAdded).resolves.toEqual({ data: { commentAdded: { text: 'Here' } } })
    })

    it('answers queries over the socket too', async () => {
      client = createClient({ url: url.replace('http', 'ws'), webSocketImpl: WebSocket })

      await expect(next('{ postCount }')).resolves.toEqual({ data: { postCount: 0 } })
    })

    it('refuses an invalid subscription', async () => {
      client = createClient({ url: url.replace('http', 'ws'), webSocketImpl: WebSocket })

      await expect(next('subscription { nope }')).rejects.toEqual([expect.objectContaining({ message: 'Cannot query field "nope" on type "Subscription".' })])
    })
  })
})
