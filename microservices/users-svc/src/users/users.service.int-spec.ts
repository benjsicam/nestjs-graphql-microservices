import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'

import { ConfigService } from '@nestjs/config'
import { PinoLogger } from 'nestjs-pino'
import Redis from 'ioredis'

import { PrismaService } from '../prisma/prisma.service'
import { EntityCache } from '../cache/entity-cache'
import { UsersService } from './users.service'

describe('UsersService (PostgreSQL, Redis)', () => {
  let prisma: PrismaService
  let redis: Redis
  let service: UsersService

  const logger = { setContext: () => undefined, warn: () => undefined } as unknown as PinoLogger
  // The cached record, '' while it is being written, or null
  const cached = async (id: string) => {
    const value = await redis.get(`user:v1:${id}`)

    return value ? JSON.parse(value) : value
  }

  beforeAll(async () => {
    prisma = new PrismaService()
    await prisma.onModuleInit()
    redis = new Redis({ host: process.env.REDIS_HOST, port: Number(process.env.REDIS_PORT) || 6379, keyPrefix: 'users-svc-test:', lazyConnect: true })
    await redis.connect()
    service = new UsersService(prisma, new EntityCache(redis, new ConfigService(), logger))
  })

  beforeEach(async () => {
    await prisma.user.deleteMany()

    const keys = await redis.keys('users-svc-test:*')
    if (keys.length > 0) await redis.unlink(...keys.map((key) => key.slice('users-svc-test:'.length)))

    for (const [index, name] of ['alice', 'bob', 'carol', 'dave', 'eve'].entries()) {
      await service.create({ name, email: `${name}@example.com`, password: 'secret', age: 20 + index })
    }
  })

  afterAll(async () => {
    await prisma.user.deleteMany()
    await prisma.onModuleDestroy()
    redis.disconnect()
  })

  it('reports a healthy database', async () => {
    await expect(prisma.isHealthy()).resolves.toBe(true)
  })

  it('pages forward and backward through ordered results', async () => {
    const names = (page) => page.edges.map(({ node }) => node.name)

    const first = await service.findMany({ orderBy: [{ name: 'desc' }], take: 2 })
    expect(names(first)).toEqual(['eve', 'dave'])
    expect(first.pageInfo).toEqual(expect.objectContaining({ hasNextPage: true, hasPreviousPage: false }))

    const second = await service.findMany({ orderBy: [{ name: 'desc' }], take: 2, after: first.pageInfo.endCursor })
    expect(names(second)).toEqual(['carol', 'bob'])

    const last = await service.findMany({ orderBy: [{ name: 'desc' }], take: 2, after: second.pageInfo.endCursor })
    expect(names(last)).toEqual(['alice'])
    expect(last.pageInfo.hasNextPage).toBe(false)

    const back = await service.findMany({ orderBy: [{ name: 'desc' }], take: 2, before: second.pageInfo.startCursor })
    expect(names(back)).toEqual(['eve', 'dave'])
    expect(back.pageInfo.hasPreviousPage).toBe(false)
  })

  it('filters with Prisma where inputs', async () => {
    await expect(service.count({ where: { name: { equals: 'ALICE', mode: 'insensitive' } } })).resolves.toBe(1)
    await expect(service.count({ where: { name: { contains: 'A', mode: 'insensitive' } } })).resolves.toBe(3)
    await expect(service.count({ where: { OR: [{ age: { gte: 23 } }, { name: 'alice' }] } })).resolves.toBe(3)
    await expect(service.count({ where: { age: { gte: 21, lte: 22 } } })).resolves.toBe(2)
  })

  it('selects fields and returns ISO dates', async () => {
    const user = await service.findFirst({ where: { email: 'bob@example.com' } })

    expect(user.createdAt).toMatch(/^\d{4}-\d{2}-\d{2}T/)

    const partial = await service.findFirst({ select: { id: true, name: true }, where: { id: user.id } })
    expect(partial).toEqual({ id: user.id, name: 'bob' })
  })

  it('updates records and bumps the version', async () => {
    const user = await service.findFirst({ where: { name: 'carol' } })
    const updated = await service.update(user.id, { age: 99 })

    expect(updated).toEqual(expect.objectContaining({ age: 99, version: user.version + 1 }))
    await expect(service.findUnique(user.id)).resolves.toEqual(expect.objectContaining({ age: 99 }))
  })

  it('deletes matching records only', async () => {
    await expect(service.deleteMany({ where: { name: { in: ['alice', 'bob'] } } })).resolves.toBe(2)
    await expect(service.count()).resolves.toBe(3)
  })

  it('caches a user by id, without the password hash', async () => {
    const { id } = await service.findFirst({ where: { name: 'alice' } })

    const user = await service.findUnique(id)

    expect(user).toEqual(expect.objectContaining({ id, name: 'alice' }))
    expect(user).not.toHaveProperty('password')
    await expect(cached(id)).resolves.toEqual(user)
    await expect(service.findUnique(id)).resolves.toEqual(user)
  })

  it('does not serve a cached user after an update', async () => {
    const { id } = await service.findFirst({ where: { name: 'bob' } })
    await service.findUnique(id)

    await service.update(id, { name: 'robert' })

    await expect(cached(id)).resolves.toBe('')
    await expect(service.findUnique(id)).resolves.toEqual(expect.objectContaining({ name: 'robert' }))
  })

  it('does not serve a cached user after a delete', async () => {
    const { id } = await service.findFirst({ where: { name: 'eve' } })
    await service.findUnique(id)

    await expect(service.deleteMany({ where: { id } })).resolves.toBe(1)

    await expect(service.findUnique(id)).resolves.toBeNull()
  })

  it('answers a lookup by ids from the cache, and the database for the rest', async () => {
    const { id: cachedId } = await service.findFirst({ where: { name: 'alice' } })
    const { id: otherId } = await service.findFirst({ where: { name: 'bob' } })
    await service.findUnique(cachedId)

    const page = await service.findMany({ where: { id: { in: [otherId, cachedId, '00000000-0000-7000-8000-000000000000'] } }, take: 3 })

    expect(page.edges.map(({ node }) => node.id)).toEqual([cachedId, otherId].sort())
    expect(page.edges.map(({ node }) => node)).not.toContainEqual(expect.objectContaining({ password: expect.anything() }))
    await expect(cached(otherId)).resolves.toEqual(expect.objectContaining({ id: otherId, name: 'bob' }))
  })
})
