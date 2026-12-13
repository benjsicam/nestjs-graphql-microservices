import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { PinoLogger } from 'nestjs-pino'

import { PrismaService } from '../prisma/prisma.service'
import { UsersService } from './users.service'

describe('UsersService (PostgreSQL)', () => {
  const logger = { setContext: vi.fn(), info: vi.fn() } as unknown as PinoLogger
  let prisma: PrismaService
  let service: UsersService

  beforeAll(async () => {
    prisma = new PrismaService()
    await prisma.onModuleInit()
    service = new UsersService(prisma, logger)
  })

  beforeEach(async () => {
    await prisma.user.deleteMany()

    for (const [index, name] of ['alice', 'bob', 'carol', 'dave', 'eve'].entries()) {
      await service.create({ name, email: `${name}@example.com`, password: 'secret', age: 20 + index })
    }
  })

  afterAll(async () => {
    await prisma.user.deleteMany()
    await prisma.onModuleDestroy()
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
})
