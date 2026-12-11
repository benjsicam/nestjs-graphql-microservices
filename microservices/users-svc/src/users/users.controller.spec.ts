import { faker } from '@faker-js/faker'
import { PinoLogger } from 'nestjs-pino'

import { UsersController } from './users.controller'
import { IUsersService } from './users.interface'
import { UserDto } from './user.dto'

const makeUser = (overrides: Partial<UserDto> = {}): UserDto => ({ id: faker.string.uuid(), name: faker.person.fullName(), email: faker.internet.email(), age: faker.number.int({ min: 18, max: 80 }), ...overrides })

describe('UsersController', () => {
  let service: jest.Mocked<IUsersService>
  let controller: UsersController

  beforeEach(() => {
    service = {
      find: jest.fn(),
      findById: jest.fn(),
      findOne: jest.fn(),
      count: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      destroy: jest.fn()
    }

    const logger = { setContext: jest.fn(), info: jest.fn() } as unknown as PinoLogger

    controller = new UsersController(service, logger)
  })

  describe('find', () => {
    it('passes the parsed query to the service', async () => {
      const page = { edges: [{ node: makeUser(), cursor: 'c1' }], pageInfo: { startCursor: 'c1', endCursor: 'c1', hasNextPage: true, hasPreviousPage: false } }
      const where = { email: faker.internet.email() }

      service.find.mockResolvedValue(page)

      const result = await controller.find({ select: ['name'], where: JSON.stringify(where), orderBy: ['createdAt', 'DESC'], limit: 10, before: 'b', after: 'a' })

      expect(service.find).toHaveBeenCalledWith({ attributes: ['id', 'name'], where, order: [['createdAt', 'DESC']], limit: 10, before: 'b', after: 'a' })
      expect(result).toBe(page)
    })

    it('defaults the page size to 25', async () => {
      service.find.mockResolvedValue({ edges: [], pageInfo: { startCursor: '', endCursor: '', hasNextPage: false, hasPreviousPage: false } })

      await controller.find({ limit: 0 })

      expect(service.find).toHaveBeenCalledWith({ attributes: undefined, where: undefined, order: undefined, limit: 25, before: undefined, after: undefined })
    })
  })

  describe('findById', () => {
    it('returns the record', async () => {
      const record = makeUser()
      service.findById.mockResolvedValue(record)

      await expect(controller.findById({ id: record.id })).resolves.toBe(record)
      expect(service.findById).toHaveBeenCalledWith(record.id)
    })

    it('throws when the record does not exist', async () => {
      service.findById.mockResolvedValue(null)

      await expect(controller.findById({ id: faker.string.uuid() })).rejects.toThrow('Record not found.')
    })
  })

  describe('findOne', () => {
    it('returns the matching record', async () => {
      const record = makeUser()
      service.findOne.mockResolvedValue(record)

      await expect(controller.findOne({ select: ['email'], where: JSON.stringify({ email: record.email }) })).resolves.toBe(record)
      expect(service.findOne).toHaveBeenCalledWith({ attributes: ['email'], where: { email: record.email } })
    })

    it('throws when nothing matches', async () => {
      service.findOne.mockResolvedValue(null)

      await expect(controller.findOne({})).rejects.toThrow('Record not found.')
      expect(service.findOne).toHaveBeenCalledWith({ attributes: undefined, where: undefined })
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

  describe('destroy', () => {
    it('wraps the deleted count in an object', async () => {
      service.destroy.mockResolvedValue(1)

      await expect(controller.destroy({ where: '{"id":"a"}' })).resolves.toEqual({ count: 1 })
      expect(service.destroy).toHaveBeenCalledWith({ where: { id: 'a' } })
    })
  })
})
