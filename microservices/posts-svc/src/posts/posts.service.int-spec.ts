import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'

import { randomUUID } from 'crypto'

import { ConfigService } from '@nestjs/config'
import { PinoLogger } from 'nestjs-pino'
import Redis from 'ioredis'

import { PrismaService } from '../prisma/prisma.service'
import { EntityCache } from '../cache/entity-cache'
import { PostsService } from './posts.service'

describe('PostsService (PostgreSQL, Redis)', () => {
  const author = randomUUID()
  let prisma: PrismaService
  let redis: Redis
  let service: PostsService

  const logger = { setContext: () => undefined, warn: () => undefined } as unknown as PinoLogger
  // The cached record, '' while it is being written, or null
  const cached = async (id: string) => {
    const value = await redis.get(`post:v1:${id}`)

    return value ? JSON.parse(value) : value
  }

  beforeAll(async () => {
    prisma = new PrismaService()
    await prisma.onModuleInit()
    redis = new Redis({ host: process.env.REDIS_HOST, port: Number(process.env.REDIS_PORT) || 6379, keyPrefix: 'posts-svc-test:', lazyConnect: true })
    await redis.connect()
    service = new PostsService(prisma, new EntityCache(redis, new ConfigService(), logger))
  })

  beforeEach(async () => {
    await prisma.post.deleteMany()

    const keys = await redis.keys('posts-svc-test:*')
    if (keys.length > 0) await redis.unlink(...keys.map((key) => key.slice('posts-svc-test:'.length)))

    for (const [index, title] of ['alpha', 'bravo', 'charlie', 'delta', 'echo'].entries()) {
      await service.create({ title, body: `${title} body`, published: index % 2 === 0, author: index < 3 ? author : randomUUID() })
    }
  })

  afterAll(async () => {
    await prisma.post.deleteMany()
    await prisma.onModuleDestroy()
    redis.disconnect()
  })

  it('reports a healthy database', async () => {
    await expect(prisma.isHealthy()).resolves.toBe(true)
  })

  it('pages forward and backward through ordered results', async () => {
    const titles = (page) => page.edges.map(({ node }) => node.title)

    const first = await service.findMany({ orderBy: [{ title: 'desc' }], take: 2 })
    expect(titles(first)).toEqual(['echo', 'delta'])

    const second = await service.findMany({ orderBy: [{ title: 'desc' }], take: 2, after: first.pageInfo.endCursor })
    expect(titles(second)).toEqual(['charlie', 'bravo'])

    const back = await service.findMany({ orderBy: [{ title: 'desc' }], take: 2, before: second.pageInfo.startCursor })
    expect(titles(back)).toEqual(['echo', 'delta'])
    expect(back.pageInfo.hasPreviousPage).toBe(false)
  })

  it('filters with Prisma where inputs', async () => {
    await expect(service.count({ where: { author } })).resolves.toBe(3)
    await expect(service.count({ where: { title: { equals: 'ALPHA', mode: 'insensitive' } } })).resolves.toBe(1)
    await expect(service.count({ where: { published: true, author } })).resolves.toBe(2)
    await expect(service.count({ where: { OR: [{ title: { startsWith: 'd' } }, { title: { endsWith: 'o' } }] } })).resolves.toBe(3)
  })

  it('updates records and bumps the version', async () => {
    const post = await service.findFirst({ where: { title: 'charlie' } })
    const updated = await service.update(post.id, { published: false, body: 'edited' })

    expect(updated).toEqual(expect.objectContaining({ published: false, body: 'edited', version: 1 }))
  })

  it('deletes matching records only', async () => {
    await expect(service.deleteMany({ where: { author } })).resolves.toBe(3)
    await expect(service.count()).resolves.toBe(2)
  })

  it('caches a post by id', async () => {
    const { id } = await service.findFirst({ where: { title: 'alpha' } })

    const post = await service.findUnique(id)

    expect(post).toEqual(expect.objectContaining({ id, title: 'alpha' }))
    await expect(cached(id)).resolves.toEqual(post)
    await expect(service.findUnique(id)).resolves.toEqual(post)
  })

  it('does not serve a cached post after an update', async () => {
    const { id } = await service.findFirst({ where: { title: 'alpha' } })
    await service.findUnique(id)

    await service.update(id, { title: 'changed' })

    await expect(cached(id)).resolves.toBe('')
    await expect(service.findUnique(id)).resolves.toEqual(expect.objectContaining({ title: 'changed' }))
  })

  it('does not serve a cached post after a delete', async () => {
    const { id } = await service.findFirst({ where: { title: 'alpha' } })
    await service.findUnique(id)

    await expect(service.deleteMany({ where: { id } })).resolves.toBe(1)

    await expect(service.findUnique(id)).resolves.toBeNull()
  })

  it('answers a lookup by ids from the cache, and the database for the rest', async () => {
    const { id: cachedId } = await service.findFirst({ where: { title: 'alpha' } })
    const { id: otherId } = await service.findFirst({ where: { title: 'bravo' } })
    await service.findUnique(cachedId)

    const page = await service.findMany({ where: { id: { in: [otherId, cachedId, '00000000-0000-7000-8000-000000000000'] } }, take: 3 })

    expect(page.edges.map(({ node }) => node.id)).toEqual([cachedId, otherId].sort())
    expect(page.edges.map(({ node }) => node)).not.toContainEqual(expect.objectContaining({ password: expect.anything() }))
    await expect(cached(otherId)).resolves.toEqual(expect.objectContaining({ id: otherId, title: 'bravo' }))
  })
})
