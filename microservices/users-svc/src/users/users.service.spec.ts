import { beforeEach, describe, expect, it, vi, type Mock } from 'vitest'

import { faker } from '@faker-js/faker'
import { PinoLogger } from 'nestjs-pino'
import { RpcException } from '@nestjs/microservices'

import { PrismaService } from '../prisma/prisma.service'
import { encodeCursor } from '../commons/cursor-pagination'
import { UsersService } from './users.service'

const makeRecord = (overrides: Record<string, any> = {}) => ({
  id: faker.string.uuid(),
  name: faker.person.fullName(),
  email: faker.internet.email(),
  password: faker.internet.password(),
  age: faker.number.int({ min: 18, max: 80 }),
  createdAt: new Date('2026-01-01T00:00:00.000Z'),
  updatedAt: new Date('2026-01-02T00:00:00.000Z'),
  version: 0,
  ...overrides
})

describe('UsersService', () => {
  let delegate: Record<string, Mock>
  let service: UsersService

  beforeEach(() => {
    delegate = {
      findMany: vi.fn(),
      findUnique: vi.fn(),
      findFirst: vi.fn(),
      count: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      deleteMany: vi.fn()
    }

    const logger = { setContext: vi.fn(), info: vi.fn() } as unknown as PinoLogger

    service = new UsersService({ user: delegate } as unknown as PrismaService, logger)
  })

  describe('findMany', () => {
    it('pages through the records and serializes them', async () => {
      const record = makeRecord()
      delegate.findMany.mockResolvedValue([record])

      const result = await service.findMany({ select: { id: true, name: true }, where: { name: { contains: 'a', mode: 'insensitive' } }, orderBy: [{ createdAt: 'desc' }], take: 10 })

      expect(delegate.findMany).toHaveBeenCalledWith({
        where: { name: { contains: 'a', mode: 'insensitive' } },
        select: { id: true, name: true },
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
  })

  describe('findUnique', () => {
    it('finds the record by id', async () => {
      const record = makeRecord()
      delegate.findUnique.mockResolvedValue(record)

      await expect(service.findUnique(record.id)).resolves.toEqual(expect.objectContaining({ id: record.id, createdAt: '2026-01-01T00:00:00.000Z' }))
      expect(delegate.findUnique).toHaveBeenCalledWith({ where: { id: record.id } })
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

      await service.findFirst({ select: { email: true }, where: { email: record.email } })

      expect(delegate.findFirst).toHaveBeenCalledWith({ where: { email: record.email }, select: { email: true } })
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

      await expect(service.count({ where: { age: { gt: 20 } } })).resolves.toBe(3)
      expect(delegate.count).toHaveBeenCalledWith({ where: { age: { gt: 20 } } })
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

      await service.create({ id: 'ignored', name: record.name, email: record.email, password: record.password, age: record.age, version: 9 })

      expect(delegate.create).toHaveBeenCalledWith({ data: { name: record.name, email: record.email, password: record.password, age: record.age } })
    })
  })

  describe('update', () => {
    it('updates the record and bumps the version', async () => {
      const record = makeRecord({ version: 1 })
      delegate.findUnique.mockResolvedValue({ id: record.id })
      delegate.update.mockResolvedValue(record)

      await expect(service.update(record.id, { name: record.name, createdAt: 'ignored' })).resolves.toEqual(expect.objectContaining({ version: 1 }))
      expect(delegate.update).toHaveBeenCalledWith({ where: { id: record.id }, data: { name: record.name, version: { increment: 1 } } })
    })

    it('throws NOT_FOUND when the record does not exist', async () => {
      delegate.findUnique.mockResolvedValue(null)

      await expect(service.update(faker.string.uuid(), { name: 'x' })).rejects.toBeInstanceOf(RpcException)
      expect(delegate.update).not.toHaveBeenCalled()
    })
  })

  describe('deleteMany', () => {
    it('deletes matching records', async () => {
      delegate.deleteMany.mockResolvedValue({ count: 2 })

      await expect(service.deleteMany({ where: { id: 'a' } })).resolves.toBe(2)
      expect(delegate.deleteMany).toHaveBeenCalledWith({ where: { id: 'a' } })
    })

    it('refuses to delete everything', async () => {
      await expect(service.deleteMany({})).rejects.toThrow('A where argument is required.')
      expect(delegate.deleteMany).not.toHaveBeenCalled()
    })
  })
})
