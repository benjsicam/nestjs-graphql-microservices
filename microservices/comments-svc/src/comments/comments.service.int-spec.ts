import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { randomUUID } from 'crypto'
import { PinoLogger } from 'nestjs-pino'

import { PrismaService } from '../prisma/prisma.service'
import { CommentsService } from './comments.service'

describe('CommentsService (PostgreSQL)', () => {
  const logger = { setContext: vi.fn(), info: vi.fn() } as unknown as PinoLogger
  const author = randomUUID()
  const post = randomUUID()
  let prisma: PrismaService
  let service: CommentsService

  beforeAll(async () => {
    prisma = new PrismaService()
    await prisma.onModuleInit()
    service = new CommentsService(prisma, logger)
  })

  beforeEach(async () => {
    await prisma.comment.deleteMany()

    for (const [index, text] of ['first', 'second', 'third', 'fourth', 'fifth'].entries()) {
      await service.create({ text, author: index < 2 ? author : randomUUID(), post: index < 4 ? post : randomUUID() })
    }
  })

  afterAll(async () => {
    await prisma.comment.deleteMany()
    await prisma.onModuleDestroy()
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
})
