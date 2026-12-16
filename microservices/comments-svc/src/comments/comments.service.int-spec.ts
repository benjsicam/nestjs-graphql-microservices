import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'

import { randomUUID } from 'crypto'

import { ConfigService } from '@nestjs/config'
import { PinoLogger } from 'nestjs-pino'
import Redis from 'ioredis'

import { PrismaService } from '../prisma/prisma.service'
import { EntityCache } from '../cache/entity-cache'
import { CommentsService } from './comments.service'

describe('CommentsService (PostgreSQL, Redis)', () => {
  const author = randomUUID()
  const post = randomUUID()
  let prisma: PrismaService
  let redis: Redis
  let service: CommentsService

  const logger = { setContext: () => undefined, warn: () => undefined } as unknown as PinoLogger
  // The cached record, '' while it is being written, or null
  const cached = async (id: string) => {
    const value = await redis.get(`comment:v1:${id}`)

    return value ? JSON.parse(value) : value
  }

  beforeAll(async () => {
    prisma = new PrismaService()
    await prisma.onModuleInit()
    redis = new Redis({ host: process.env.REDIS_HOST, port: Number(process.env.REDIS_PORT) || 6379, keyPrefix: 'comments-svc-test:', lazyConnect: true })
    await redis.connect()
    service = new CommentsService(prisma, new EntityCache(redis, new ConfigService(), logger))
  })

  beforeEach(async () => {
    await prisma.comment.deleteMany()

    const keys = await redis.keys('comments-svc-test:*')
    if (keys.length > 0) await redis.unlink(...keys.map((key) => key.slice('comments-svc-test:'.length)))

    for (const [index, text] of ['first', 'second', 'third', 'fourth', 'fifth'].entries()) {
      await service.create({ text, author: index < 2 ? author : randomUUID(), post: index < 4 ? post : randomUUID() })
    }
  })

  afterAll(async () => {
    await prisma.comment.deleteMany()
    await prisma.onModuleDestroy()
    redis.disconnect()
  })

  it('reports a healthy database', async () => {
    await expect(prisma.isHealthy()).resolves.toBe(true)
  })

  it('pages through the comments of a post in creation order', async () => {
    const texts = (page) => page.edges.map(({ node }) => node.text)

    const first = await service.findMany({ where: { post }, orderBy: [{ createdAt: 'asc' }], take: 3 })
    expect(texts(first)).toEqual(['first', 'second', 'third'])
    expect(first.pageInfo.hasNextPage).toBe(true)

    const second = await service.findMany({ where: { post }, orderBy: [{ createdAt: 'asc' }], take: 3, after: first.pageInfo.endCursor })
    expect(texts(second)).toEqual(['fourth'])
    expect(second.pageInfo.hasNextPage).toBe(false)
  })

  it('filters with Prisma where inputs', async () => {
    await expect(service.count({ where: { author } })).resolves.toBe(2)
    await expect(service.count({ where: { text: { endsWith: 'TH', mode: 'insensitive' } } })).resolves.toBe(2)
    await expect(service.count({ where: { post, text: { notIn: ['first'] } } })).resolves.toBe(3)
  })

  it('updates records and bumps the version', async () => {
    const comment = await service.findFirst({ where: { text: 'third' } })
    const updated = await service.update(comment.id, { text: 'edited' })

    expect(updated).toEqual(expect.objectContaining({ text: 'edited', version: 1 }))
  })

  it('deletes matching records only', async () => {
    await expect(service.deleteMany({ where: { post } })).resolves.toBe(4)
    await expect(service.count()).resolves.toBe(1)
  })

  it('hides and shows the comments of a post without changing their version or updatedAt, and uncaches them', async () => {
    const before = await prisma.comment.findMany({ where: { post }, orderBy: { id: 'asc' } })
    await service.findUnique(before[0].id)

    await expect(service.setPostVisibility({ post, draft: true, author })).resolves.toBe(4)
    await expect(service.setPostVisibility({ post, draft: true, author })).resolves.toBe(0)

    const hidden = await prisma.comment.findMany({ where: { post }, orderBy: { id: 'asc' } })
    expect(hidden.map(({ postDraft, postAuthor }) => ({ postDraft, postAuthor }))).toEqual(before.map(() => ({ postDraft: true, postAuthor: author })))
    expect(hidden.map(({ updatedAt, version }) => ({ updatedAt, version }))).toEqual(before.map(({ updatedAt, version }) => ({ updatedAt, version })))
    // Guarded, as after any write, so that the next read loads it from the database
    expect(await cached(before[0].id)).toBe('')
    await expect(service.findUnique(before[0].id)).resolves.toEqual(expect.objectContaining({ postDraft: true, postAuthor: author }))
    expect(await service.count({ where: { postDraft: false } })).toBe(1)

    await expect(service.setPostVisibility({ post, draft: false, author })).resolves.toBe(4)
    expect(await service.count({ where: { postDraft: false } })).toBe(5)
  })

  it('caches a comment by id', async () => {
    const { id } = await service.findFirst({ where: { text: 'first' } })

    const comment = await service.findUnique(id)

    expect(comment).toEqual(expect.objectContaining({ id, text: 'first' }))
    await expect(cached(id)).resolves.toEqual(comment)
    await expect(service.findUnique(id)).resolves.toEqual(comment)
  })

  it('does not serve a cached comment after an update', async () => {
    const { id } = await service.findFirst({ where: { text: 'first' } })
    await service.findUnique(id)

    await service.update(id, { text: 'changed' })

    await expect(cached(id)).resolves.toBe('')
    await expect(service.findUnique(id)).resolves.toEqual(expect.objectContaining({ text: 'changed' }))
  })

  it('does not serve a cached comment after a delete', async () => {
    const { id } = await service.findFirst({ where: { text: 'first' } })
    await service.findUnique(id)

    await expect(service.deleteMany({ where: { id } })).resolves.toBe(1)

    await expect(service.findUnique(id)).resolves.toBeNull()
  })

  it('answers a lookup by ids from the cache, and the database for the rest', async () => {
    const { id: cachedId } = await service.findFirst({ where: { text: 'first' } })
    const { id: otherId } = await service.findFirst({ where: { text: 'second' } })
    await service.findUnique(cachedId)

    const page = await service.findMany({ where: { id: { in: [otherId, cachedId, '00000000-0000-7000-8000-000000000000'] } }, take: 3 })

    expect(page.edges.map(({ node }) => node.id)).toEqual([cachedId, otherId].sort())
    expect(page.edges.map(({ node }) => node)).not.toContainEqual(expect.objectContaining({ password: expect.anything() }))
    await expect(cached(otherId)).resolves.toEqual(expect.objectContaining({ id: otherId, text: 'second' }))
  })
})
