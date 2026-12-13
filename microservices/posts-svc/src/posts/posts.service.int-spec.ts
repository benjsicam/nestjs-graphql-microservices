import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { randomUUID } from 'crypto'
import { PinoLogger } from 'nestjs-pino'

import { PrismaService } from '../prisma/prisma.service'
import { PostsService } from './posts.service'

describe('PostsService (PostgreSQL)', () => {
  const logger = { setContext: vi.fn(), info: vi.fn() } as unknown as PinoLogger
  const author = randomUUID()
  let prisma: PrismaService
  let service: PostsService

  beforeAll(async () => {
    prisma = new PrismaService()
    await prisma.onModuleInit()
    service = new PostsService(prisma, logger)
  })

  beforeEach(async () => {
    await prisma.post.deleteMany()

    for (const [index, title] of ['alpha', 'bravo', 'charlie', 'delta', 'echo'].entries()) {
      await service.create({ title, body: `${title} body`, published: index % 2 === 0, author: index < 3 ? author : randomUUID() })
    }
  })

  afterAll(async () => {
    await prisma.post.deleteMany()
    await prisma.onModuleDestroy()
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
})
