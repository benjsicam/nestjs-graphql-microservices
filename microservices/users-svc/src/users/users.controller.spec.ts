import { beforeEach, describe, expect, it, vi, type Mocked } from 'vitest'

import { faker } from '@faker-js/faker'
import { PinoLogger } from 'nestjs-pino'

import { UsersController } from './users.controller'
import { IUsersService } from './users.interface'
import { UserDto } from './user.dto'

const makeUser = (overrides: Partial<UserDto> = {}): UserDto => ({ id: faker.string.uuid(), name: faker.person.fullName(), email: faker.internet.email(), age: faker.number.int({ min: 18, max: 80 }), ...overrides })

describe('UsersController', () => {
  let service: Mocked<IUsersService>
  let controller: UsersController

  beforeEach(() => {
    service = {
      findMany: vi.fn(),
      findUnique: vi.fn(),
      findFirst: vi.fn(),
      count: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      deleteMany: vi.fn()
    }

    const logger = { setContext: vi.fn(), info: vi.fn() } as unknown as PinoLogger

    controller = new UsersController(service, logger)
  })

  describe('findMany', () => {
    it('decodes the query into Prisma arguments', async () => {
      const page = { edges: [{ node: makeUser(), cursor: 'c1' }], pageInfo: { startCursor: 'c1', endCursor: 'c1', hasNextPage: true, hasPreviousPage: false } }
      const where = { email: { endsWith: '@example.com' } }

      service.findMany.mockResolvedValue(page)

      const result = await controller.findMany({ select: ['name'], where: JSON.stringify(where), orderBy: '[{"createdAt":"desc"}]', take: 10, before: 'b', after: 'a' })

      expect(service.findMany).toHaveBeenCalledWith({ select: { name: true }, where, orderBy: [{ createdAt: 'desc' }], take: 10, before: 'b', after: 'a' })
      expect(result).toBe(page)
    })

    it('leaves out empty arguments', async () => {
      service.findMany.mockResolvedValue({ edges: [], pageInfo: { startCursor: '', endCursor: '', hasNextPage: false, hasPreviousPage: false } })

      await controller.findMany({ select: [], where: '', orderBy: '', take: 0, before: '', after: '' })

      expect(service.findMany).toHaveBeenCalledWith({ select: undefined, where: undefined, orderBy: undefined, take: 0, before: undefined, after: undefined })
    })
  })

  describe('findUnique', () => {
    it('returns the record', async () => {
      const record = makeUser()
      service.findUnique.mockResolvedValue(record)

      await expect(controller.findUnique({ id: record.id })).resolves.toBe(record)
      expect(service.findUnique).toHaveBeenCalledWith(record.id)
    })

    it('throws when the record does not exist', async () => {
      service.findUnique.mockResolvedValue(null)

      await expect(controller.findUnique({ id: faker.string.uuid() })).rejects.toThrow('Record not found.')
    })
  })

  describe('findFirst', () => {
    it('returns the matching record', async () => {
      const record = makeUser()
      service.findFirst.mockResolvedValue(record)

      await expect(controller.findFirst({ select: ['email'], where: JSON.stringify({ email: record.email }) })).resolves.toBe(record)
      expect(service.findFirst).toHaveBeenCalledWith({ select: { email: true }, where: { email: record.email } })
    })

    it('throws when nothing matches', async () => {
      service.findFirst.mockResolvedValue(null)

      await expect(controller.findFirst({})).rejects.toThrow('Record not found.')
      expect(service.findFirst).toHaveBeenCalledWith({ select: undefined, where: undefined })
    })
  })

  describe('count', () => {
    it('wraps the count in an object', async () => {
      service.count.mockResolvedValue(4)

      await expect(controller.count({ where: '{"age":3}' })).resolves.toEqual({ count: 4 })
      expect(service.count).toHaveBeenCalledWith({ where: { age: 3 } })
    })
  })

  describe('create', () => {
    it('creates the record', async () => {
      const record = makeUser()
      service.create.mockResolvedValue(record)

      await expect(controller.create(record)).resolves.toBe(record)
    })
  })

  describe('update', () => {
    it('updates the record', async () => {
      const record = makeUser()
      service.update.mockResolvedValue(record)

      await expect(controller.update({ id: record.id, data: { name: record.name } })).resolves.toBe(record)
      expect(service.update).toHaveBeenCalledWith(record.id, { name: record.name })
    })
  })

  describe('deleteMany', () => {
    it('wraps the deleted count in an object', async () => {
      service.deleteMany.mockResolvedValue(1)

      await expect(controller.deleteMany({ where: '{"id":"a"}' })).resolves.toEqual({ count: 1 })
      expect(service.deleteMany).toHaveBeenCalledWith({ where: { id: 'a' } })
    })
  })
})
