import { beforeEach, describe, expect, it, vi, type Mock } from 'vitest'

import { ClientGrpcProxy } from '@nestjs/microservices'
import { GraphQLResolveInfo } from 'graphql'
import { of } from 'rxjs'

import { currentRequestId, requestContext } from '../logging/request-context'
import { DataLoaders, MAX_BATCH_SIZE } from './data-loaders'

type Operation = 'query' | 'mutation' | 'subscription'

/** What the loaders read of a field's resolve info: the operation's type, the field's path and the root value. */
const infoOf = (operation: Operation, path: (string | number)[] = ['field'], rootValue: unknown = undefined): GraphQLResolveInfo =>
  ({
    operation: { operation },
    path: path.reduce<any>((prev, key) => ({ prev, key }), undefined),
    rootValue
  }) as unknown as GraphQLResolveInfo

const pageOf = (...nodes: { id: string }[]) => ({ edges: nodes.map((node) => ({ node, cursor: node.id })), pageInfo: {} })

describe('DataLoaders', () => {
  let users: { findMany: Mock }
  let posts: { findMany: Mock; findManyBatch: Mock }
  let comments: { findMany: Mock; findManyBatch: Mock }
  let loaders: DataLoaders

  const client = (service: unknown) => ({ getService: () => service }) as unknown as ClientGrpcProxy

  beforeEach(() => {
    // Answers with the records whose ids were asked for, as the services do, in their own order
    const byIds = vi.fn(({ where }) =>
      of(
        pageOf(
          ...JSON.parse(where)
            .id.in.filter((id: string) => id !== 'missing')
            .reverse()
            .map((id: string) => ({ id }))
        )
      )
    )

    users = { findMany: byIds }
    posts = { findMany: vi.fn(byIds), findManyBatch: vi.fn(({ values }) => of({ results: values.map((value: string) => pageOf({ id: `post-of-${value}` })) })) }
    comments = { findMany: vi.fn(), findManyBatch: vi.fn(({ values }) => of({ results: values.map((value: string) => pageOf({ id: `comment-of-${value}` })) })) }
    loaders = new DataLoaders(client(users), client(posts), client(comments))
    loaders.onModuleInit()
  })

  describe('by id', () => {
    it('loads the records of a batch with one findMany, in the order of the ids', async () => {
      const operation = loaders.of({}, infoOf('query'))

      await expect(Promise.all(['a', 'b', 'a', 'c'].map((id) => operation.users.load(id)))).resolves.toEqual([{ id: 'a' }, { id: 'b' }, { id: 'a' }, { id: 'c' }])

      expect(users.findMany).toHaveBeenCalledTimes(1)
      expect(users.findMany).toHaveBeenCalledWith({ where: JSON.stringify({ id: { in: ['a', 'b', 'c'] } }), take: 3 })
    })

    it('fails only the loads of records that do not exist, with NOT_FOUND', async () => {
      const operation = loaders.of({}, infoOf('query'))
      const [found, missing] = await Promise.allSettled([operation.posts.load('a'), operation.posts.load('missing')])

      expect(found).toEqual({ status: 'fulfilled', value: { id: 'a' } })
      expect(missing).toMatchObject({ status: 'rejected', reason: { message: 'Record not found.', extensions: { code: 'NOT_FOUND' } } })
    })

    it(`loads at most ${MAX_BATCH_SIZE} records per call`, async () => {
      const operation = loaders.of({}, infoOf('query'))
      const ids = Array.from({ length: MAX_BATCH_SIZE + 1 }, (_, index) => `user-${index}`)

      await Promise.all(ids.map((id) => operation.users.load(id)))

      expect(users.findMany.mock.calls.map(([{ take }]) => take)).toEqual([MAX_BATCH_SIZE, 1])
    })

    it('calls the service with the id of the request that loads', async () => {
      const seen: (string | undefined)[] = []

      users.findMany.mockImplementation(({ where }) => {
        seen.push(currentRequestId())

        return of(pageOf(...JSON.parse(where).id.in.map((id: string) => ({ id }))))
      })

      await requestContext.run({ requestId: 'request-1' }, () => loaders.of({}, infoOf('query')).users.load('a'))

      expect(seen).toEqual(['request-1'])
    })
  })

  describe('by parent', () => {
    it('loads the pages of a batch of parents with one findManyBatch, in the order of the parents', async () => {
      const operation = loaders.of({}, infoOf('query'))
      const query = { where: '{"title":"x"}', take: 2 }

      const pages = await Promise.all(['u1', 'u2'].map((id) => operation.postsBy('author', query).load(id)))

      expect(pages).toEqual([pageOf({ id: 'post-of-u1' }), pageOf({ id: 'post-of-u2' })])
      expect(posts.findManyBatch).toHaveBeenCalledTimes(1)
      expect(posts.findManyBatch).toHaveBeenCalledWith({ query, field: 'author', values: ['u1', 'u2'] })
    })

    it('batches each query, field and service apart', async () => {
      const operation = loaders.of({}, infoOf('query'))

      await Promise.all([
        operation.commentsBy('post', { take: 1 }).load('p1'),
        operation.commentsBy('post', { take: 1 }).load('p2'),
        operation.commentsBy('post', { take: 2 }).load('p1'),
        operation.commentsBy('author', { take: 1 }).load('u1'),
        operation.postsBy('author', { take: 1 }).load('u1')
      ])

      expect(comments.findManyBatch.mock.calls).toEqual([
        [{ query: { take: 1 }, field: 'post', values: ['p1', 'p2'] }],
        [{ query: { take: 2 }, field: 'post', values: ['p1'] }],
        [{ query: { take: 1 }, field: 'author', values: ['u1'] }]
      ])
      expect(posts.findManyBatch).toHaveBeenCalledTimes(1)
    })
  })

  describe('scope', () => {
    it('shares loaders within a query operation, and never between operations', () => {
      const context = {}
      const operation = loaders.of(context, infoOf('query', ['posts', 'edges', 0, 'node', 'author']))

      expect(loaders.of(context, infoOf('query', ['me', 'posts']))).toBe(operation)
      expect(loaders.of({}, infoOf('query'))).not.toBe(operation)
    })

    it('gives each root field of a mutation loaders of its own, since it runs after the changes before it', () => {
      const context = {}
      const first = loaders.of(context, infoOf('mutation', ['first', 'comment', 'post']))

      expect(loaders.of(context, infoOf('mutation', ['first', 'comment', 'author']))).toBe(first)
      expect(loaders.of(context, infoOf('mutation', ['second', 'comment', 'post']))).not.toBe(first)
    })

    it('gives each event of a subscription loaders of its own', () => {
      const context = {}
      const event = { id: 'post-1' }
      const loadersOfEvent = loaders.of(context, infoOf('subscription', ['postAdded', 'author'], event))

      expect(loaders.of(context, infoOf('subscription', ['postAdded', 'comments'], event))).toBe(loadersOfEvent)
      expect(loaders.of(context, infoOf('subscription', ['postAdded', 'author'], { id: 'post-2' }))).not.toBe(loadersOfEvent)
    })

    it('caches nothing for an event that is not an object', () => {
      const context = {}

      expect(loaders.of(context, infoOf('subscription', ['count'], 1))).not.toBe(loaders.of(context, infoOf('subscription', ['count'], 1)))
      expect(loaders.of(context, infoOf('subscription', ['count'], null))).not.toBe(loaders.of(context, infoOf('subscription', ['count'], null)))
    })
  })
})
