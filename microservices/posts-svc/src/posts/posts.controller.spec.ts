import { faker } from '@faker-js/faker'
import { PinoLogger } from 'nestjs-pino'
import { Metadata } from '@grpc/grpc-js'
import { RpcException } from '@nestjs/microservices'

import { PostsController } from './posts.controller'
import { IPostsService } from './posts.interface'
import { PostDto } from './post.dto'

const makePost = (overrides: Partial<PostDto> = {}): PostDto => ({ id: faker.string.uuid(), title: faker.lorem.sentence(), body: faker.lorem.paragraph(), published: true, author: faker.string.uuid(), ...overrides })

describe('PostsController', () => {
  let service: jest.Mocked<IPostsService>
  let controller: PostsController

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

    controller = new PostsController(service, logger)
  })

  describe('find', () => {
    it('passes the parsed query to the service', async () => {
      const page = { edges: [{ node: makePost(), cursor: 'c1' }], pageInfo: { startCursor: 'c1', endCursor: 'c1', hasNextPage: true, hasPreviousPage: false } }
      const where = { body: faker.lorem.paragraph() }

      service.find.mockResolvedValue(page)

      const result = await controller.find({ select: ['title'], where: JSON.stringify(where), orderBy: ['createdAt', 'DESC'], limit: 10, before: 'b', after: 'a' })

      expect(service.find).toHaveBeenCalledWith({ attributes: ['id', 'title'], where, order: [['createdAt', 'DESC']], limit: 10, before: 'b', after: 'a' })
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
      const record = makePost()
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
      const record = makePost()
      service.findOne.mockResolvedValue(record)

      await expect(controller.findOne({ select: ['body'], where: JSON.stringify({ body: record.body }) })).resolves.toBe(record)
      expect(service.findOne).toHaveBeenCalledWith({ attributes: ['body'], where: { body: record.body } })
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

      await expect(controller.count({ where: '{"version":3}' })).resolves.toEqual({ count: 4 })
      expect(service.count).toHaveBeenCalledWith({ where: { version: 3 } })
    })
  })

  describe('create', () => {
    it('creates the record', async () => {
      const record = makePost()
      service.create.mockResolvedValue(record)

      await expect(controller.create(record)).resolves.toBe(record)
    })
  })

  describe('update', () => {
    const metadataFor = (user: string): Metadata => {
      const metadata = new Metadata()
      metadata.add('user', user)
      return metadata
    }

    it('updates a record owned by the calling user', async () => {
      const record = makePost()
      const updated = makePost({ id: record.id })

      service.findById.mockResolvedValue(record)
      service.update.mockResolvedValue(updated)

      await expect(controller.update({ id: record.id, data: { author: record.author } }, metadataFor(record.author))).resolves.toBe(updated)
      expect(service.update).toHaveBeenCalledWith(record.id, { author: record.author })
    })

    it('rejects updates from other users', async () => {
      const record = makePost()

      service.findById.mockResolvedValue(record)

      await expect(controller.update({ id: record.id, data: {} }, metadataFor(faker.string.uuid()))).rejects.toThrow('You are not allowed to modify this post.')
      expect(service.update).not.toHaveBeenCalled()
    })

    it('rejects updates without a user', async () => {
      service.findById.mockResolvedValue(makePost())

      await expect(controller.update({ id: faker.string.uuid(), data: {} }, new Metadata())).rejects.toBeInstanceOf(RpcException)
    })

    it('throws NOT_FOUND for a missing record', async () => {
      service.findById.mockResolvedValue(null)

      await expect(controller.update({ id: faker.string.uuid(), data: {} }, metadataFor(faker.string.uuid()))).rejects.toThrow('Record not found.')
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
