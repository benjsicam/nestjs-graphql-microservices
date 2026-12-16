import { beforeEach, describe, expect, it, vi, type Mock } from 'vitest'

import { faker } from '@faker-js/faker'
import { RpcException } from '@nestjs/microservices'

import { PrismaService } from '../prisma/prisma.service'
import { EntityCache } from '../cache/entity-cache'
import { encodeCursor } from '../commons/cursor-pagination'
import { DELETE_BATCH_SIZE, VISIBILITY_BATCH_SIZE, CommentsService } from './comments.service'

const makeRecord = (overrides: Record<string, any> = {}) => ({
  id: faker.string.uuid(),
  text: faker.lorem.sentence(),
  author: faker.string.uuid(),
  post: faker.string.uuid(),
  createdAt: new Date('2026-01-01T00:00:00.000Z'),
  updatedAt: new Date('2026-01-02T00:00:00.000Z'),
  version: 0,
  ...overrides
})

describe('CommentsService', () => {
  let delegate: Record<string, Mock>
  let cache: { read: Mock; readMany: Mock; write: Mock }
  let service: CommentsService
  let transaction: Mock

  beforeEach(() => {
    delegate = {
      findMany: vi.fn(),
      findUnique: vi.fn(),
      findFirst: vi.fn(),
      count: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      updateMany: vi.fn(),
      deleteMany: vi.fn()
    }

    // Passes every read and write through (EntityCache has its own tests)
    cache = {
      read: vi.fn((entity: string, id: string, load: () => Promise<unknown>) => load()),
      readMany: vi.fn((entity: string, ids: string[], load: (ids: string[]) => Promise<unknown>) => load(ids)),
      write: vi.fn((entity: string, ids: string[], write: () => Promise<unknown>) => write())
    }

    transaction = vi.fn((operations: Promise<unknown>[]) => Promise.all(operations))
    service = new CommentsService({ comment: delegate, $transaction: transaction } as unknown as PrismaService, cache as unknown as EntityCache)
  })

  describe('findMany', () => {
    it('pages through the records and serializes them', async () => {
      const record = makeRecord()
      delegate.findMany.mockResolvedValue([record])

      const result = await service.findMany({ select: { id: true, text: true }, where: { text: { contains: 'a', mode: 'insensitive' } }, orderBy: [{ createdAt: 'desc' }], take: 10 })

      expect(delegate.findMany).toHaveBeenCalledWith({
        where: { text: { contains: 'a', mode: 'insensitive' } },
        select: { id: true, text: true },
        orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
        take: 11
      })
      expect(result.edges).toEqual([{ node: { ...record, createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-02T00:00:00.000Z' }, cursor: encodeCursor(record.id) }])
      expect(result.pageInfo.hasNextPage).toBe(false)
    })

    it('works without a query', async () => {
      delegate.findMany.mockResolvedValue([])

      await expect(service.findMany()).resolves.toEqual(expect.objectContaining({ edges: [] }))
    })

    it('reads a lookup by ids through the cache', async () => {
      const [first, second] = [makeRecord({ id: '0193b7a8-0000-7000-8000-00000000000a' }), makeRecord({ id: '0193b7a8-0000-7000-8000-00000000000b' })]
      delegate.findMany.mockResolvedValue([second, first])

      const result = await service.findMany({ where: { id: { in: [second.id, first.id] } }, take: 2 })

      expect(cache.readMany).toHaveBeenCalledWith('comment', [second.id, first.id], expect.any(Function))
      expect(delegate.findMany).toHaveBeenCalledWith({ where: { id: { in: [second.id, first.id] } } })
      expect(result.edges.map(({ node }) => node.id)).toEqual([first.id, second.id])
      expect(result.edges[0].node.createdAt).toBe('2026-01-01T00:00:00.000Z')
    })
  })

  describe('findUnique', () => {
    it('finds the record by id, through the cache', async () => {
      const record = makeRecord()
      delegate.findUnique.mockResolvedValue(record)

      await expect(service.findUnique(record.id)).resolves.toEqual(expect.objectContaining({ id: record.id, createdAt: '2026-01-01T00:00:00.000Z' }))
      expect(delegate.findUnique).toHaveBeenCalledWith({ where: { id: record.id } })
      expect(cache.read).toHaveBeenCalledWith('comment', record.id, expect.any(Function))
    })

    it('returns null when missing', async () => {
      delegate.findUnique.mockResolvedValue(null)

      await expect(service.findUnique(faker.string.uuid())).resolves.toBeNull()
    })
  })

  describe('findFirst', () => {
    it('passes where and select to Prisma', async () => {
      const record = makeRecord()
      delegate.findFirst.mockResolvedValue(record)

      await service.findFirst({ select: { post: true }, where: { post: record.post } })

      expect(delegate.findFirst).toHaveBeenCalledWith({ where: { post: record.post }, select: { post: true } })
    })

    it('works without a query', async () => {
      delegate.findFirst.mockResolvedValue(null)

      await expect(service.findFirst()).resolves.toBeNull()
      expect(delegate.findFirst).toHaveBeenCalledWith({ where: undefined, select: undefined })
    })
  })

  describe('count', () => {
    it('counts matching records', async () => {
      delegate.count.mockResolvedValue(3)

      await expect(service.count({ where: { version: { gt: 20 } } })).resolves.toBe(3)
      expect(delegate.count).toHaveBeenCalledWith({ where: { version: { gt: 20 } } })
    })

    it('counts everything without a query', async () => {
      delegate.count.mockResolvedValue(7)

      await expect(service.count()).resolves.toBe(7)
    })
  })

  describe('create', () => {
    it('creates the record from writable fields only', async () => {
      const record = makeRecord()
      delegate.create.mockResolvedValue(record)

      await service.create({ id: 'ignored', text: record.text, author: record.author, post: record.post, version: 9 })

      expect(delegate.create).toHaveBeenCalledWith({ data: { text: record.text, author: record.author, post: record.post } })
    })
  })

  describe('update', () => {
    it('updates the record and bumps the version', async () => {
      const record = makeRecord({ version: 1 })
      delegate.findUnique.mockResolvedValue({ id: record.id })
      delegate.update.mockResolvedValue(record)

      await expect(service.update(record.id, { text: record.text, createdAt: 'ignored' })).resolves.toEqual(expect.objectContaining({ version: 1 }))
      expect(delegate.update).toHaveBeenCalledWith({ where: { id: record.id }, data: { text: record.text, version: { increment: 1 } } })
      expect(cache.write).toHaveBeenCalledWith('comment', [record.id], expect.any(Function))
    })

    it('throws NOT_FOUND when the record does not exist', async () => {
      delegate.findUnique.mockResolvedValue(null)

      await expect(service.update(faker.string.uuid(), { text: 'x' })).rejects.toBeInstanceOf(RpcException)
      expect(delegate.update).not.toHaveBeenCalled()
    })
  })

  describe('deleteMany', () => {
    it('deletes matching records and uncaches them', async () => {
      delegate.findMany.mockResolvedValue([{ id: 'a' }, { id: 'b' }])
      delegate.deleteMany.mockResolvedValue({ count: 2 })

      await expect(service.deleteMany({ where: { author: 'u' } })).resolves.toBe(2)
      expect(delegate.findMany).toHaveBeenCalledWith({ where: { author: 'u' }, select: { id: true }, take: DELETE_BATCH_SIZE })
      expect(delegate.deleteMany).toHaveBeenCalledWith({ where: { AND: [{ author: 'u' }, { id: { in: ['a', 'b'] } }] } })
      expect(cache.write).toHaveBeenCalledWith('comment', ['a', 'b'], expect.any(Function))
    })

    it('deletes in batches until one is not full', async () => {
      const full = Array.from({ length: DELETE_BATCH_SIZE }, (_, index) => ({ id: `id-${index}` }))
      delegate.findMany.mockResolvedValueOnce(full).mockResolvedValueOnce(full).mockResolvedValueOnce([])
      delegate.deleteMany.mockResolvedValue({ count: DELETE_BATCH_SIZE })

      await expect(service.deleteMany({ where: { author: 'u' } })).resolves.toBe(2 * DELETE_BATCH_SIZE)
      expect(delegate.findMany).toHaveBeenCalledTimes(3)
      expect(cache.write).toHaveBeenCalledTimes(2)
    })

    it('deletes nothing when nothing matches', async () => {
      delegate.findMany.mockResolvedValue([])

      await expect(service.deleteMany({ where: { id: 'a' } })).resolves.toBe(0)
      expect(delegate.deleteMany).not.toHaveBeenCalled()
    })

    it('refuses to delete everything', async () => {
      await expect(service.deleteMany({})).rejects.toThrow('A where argument is required.')
      expect(delegate.deleteMany).not.toHaveBeenCalled()
    })
  })

  describe('setPostVisibility', () => {
    const where = { post: 'p', OR: [{ postDraft: false }, { postAuthor: null }, { postAuthor: { not: 'u' } }] }

    it('updates the comments that differ, keeping their updatedAt, and uncaches them', async () => {
      const updatedAt = new Date('2026-01-02T00:00:00.000Z')
      delegate.findMany.mockResolvedValue([{ id: 'a', updatedAt, version: 3 }])
      delegate.updateMany.mockResolvedValue({ count: 1 })

      await expect(service.setPostVisibility({ post: 'p', draft: true, author: 'u' })).resolves.toBe(1)
      expect(delegate.findMany).toHaveBeenCalledWith({ where, select: { id: true, updatedAt: true, version: true }, take: VISIBILITY_BATCH_SIZE })
      expect(delegate.updateMany).toHaveBeenCalledWith({ where: { id: 'a', version: 3 }, data: { postDraft: true, postAuthor: 'u', updatedAt } })
      expect(cache.write).toHaveBeenCalledWith('comment', ['a'], expect.any(Function))
      expect(transaction).toHaveBeenCalledTimes(1)
    })

    it('takes again a comment edited between the read and the write, so that the edit keeps its updatedAt', async () => {
      const read = new Date('2026-01-02T00:00:00.000Z')
      const edited = new Date('2026-01-03T00:00:00.000Z')
      delegate.findMany.mockResolvedValueOnce([{ id: 'a', updatedAt: read, version: 3 }]).mockResolvedValueOnce([{ id: 'a', updatedAt: edited, version: 4 }])
      delegate.updateMany.mockResolvedValueOnce({ count: 0 }).mockResolvedValueOnce({ count: 1 })

      await expect(service.setPostVisibility({ post: 'p', draft: true, author: 'u' })).resolves.toBe(1)
      expect(delegate.updateMany).toHaveBeenLastCalledWith({ where: { id: 'a', version: 4 }, data: { postDraft: true, postAuthor: 'u', updatedAt: edited } })
      expect(delegate.findMany).toHaveBeenCalledTimes(2)
    })

    it('updates in batches until one is not full', async () => {
      const full = Array.from({ length: VISIBILITY_BATCH_SIZE }, (_, index) => ({ id: `id-${index}`, updatedAt: new Date(), version: 0 }))
      delegate.findMany.mockResolvedValueOnce(full).mockResolvedValueOnce([])
      delegate.updateMany.mockResolvedValue({ count: 1 })

      await expect(service.setPostVisibility({ post: 'p', draft: false, author: 'u' })).resolves.toBe(VISIBILITY_BATCH_SIZE)
      expect(delegate.findMany).toHaveBeenCalledTimes(2)
      expect(delegate.findMany).toHaveBeenLastCalledWith(expect.objectContaining({ where: { ...where, OR: [{ postDraft: true }, ...where.OR.slice(1)] } }))
    })

    it('changes nothing when every comment already matches', async () => {
      delegate.findMany.mockResolvedValue([])

      await expect(service.setPostVisibility({ post: 'p', draft: true, author: 'u' })).resolves.toBe(0)
      expect(transaction).not.toHaveBeenCalled()
    })
  })
})
