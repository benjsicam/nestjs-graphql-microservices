import { Metadata } from '@grpc/grpc-js'
import { faker } from '@faker-js/faker'
import { PinoLogger } from 'nestjs-pino'

import { CommentsController } from './comments.controller'
import { ICommentsService } from './comments.interface'
import { Comment } from './comment.model'

const makeComment = (overrides: Record<string, any> = {}): Comment => ({ id: faker.string.uuid(), text: faker.lorem.sentence(), author: faker.string.uuid(), post: faker.string.uuid(), ...overrides }) as unknown as Comment

describe('CommentsController', () => {
  let service: jest.Mocked<ICommentsService>
  let controller: CommentsController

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

    controller = new CommentsController(service, logger)
  })

  describe('find', () => {
    it('passes the parsed query to the service and maps the pagination result', async () => {
      const record = makeComment()
      const where = { post: faker.string.uuid() }

      service.find.mockResolvedValue({
        totalCount: 1,
        edges: [{ node: record, cursor: 'cursor-1' }],
        pageInfo: { startCursor: 'cursor-1', endCursor: null, hasNextPage: true, hasPreviousPage: false }
      })

      const result = await controller.find({ where: JSON.stringify(where), orderBy: ['createdAt', 'DESC'], limit: 10 })

      expect(service.find).toHaveBeenCalledWith({
        attributes: undefined,
        where,
        order: [['createdAt', 'DESC']],
        limit: 10,
        before: undefined,
        after: undefined
      })
      expect(result.edges).toEqual([{ node: record, cursor: 'cursor-1' }])
      expect(result.pageInfo).toEqual({ startCursor: 'cursor-1', endCursor: '', hasNextPage: true, hasPreviousPage: false })
    })

    it('defaults the page size to 25', async () => {
      service.find.mockResolvedValue({
        totalCount: 0,
        edges: [],
        pageInfo: { startCursor: null, endCursor: null, hasNextPage: false, hasPreviousPage: false }
      })

      await controller.find({})

      expect(service.find).toHaveBeenCalledWith(expect.objectContaining({ limit: 25, where: undefined, order: undefined }))
    })
  })

  describe('findById', () => {
    it('returns the record', async () => {
      const record = makeComment()
      service.findById.mockResolvedValue(record)

      await expect(controller.findById({ id: record.id })).resolves.toBe(record)
      expect(service.findById).toHaveBeenCalledWith(record.id)
    })

    it('throws when the record does not exist', async () => {
      service.findById.mockResolvedValue(null)

      await expect(controller.findById({ id: faker.string.uuid() })).rejects.toThrow('Record not found.')
    })
  })

  describe('count', () => {
    it('wraps the count in an object', async () => {
      const count = faker.number.int({ min: 1, max: 100 })
      service.count.mockResolvedValue(count)

      await expect(controller.count({})).resolves.toEqual({ count })
    })
  })

  describe('update', () => {
    it('updates a record owned by the calling user', async () => {
      const record = makeComment()
      const updated = makeComment({ id: record.id })
      const metadata = new Metadata()
      metadata.add('user', record.author)

      service.findById.mockResolvedValue(record)
      service.update.mockResolvedValue(updated)

      await expect(controller.update({ id: record.id, data: { text: faker.lorem.sentence() } }, metadata)).resolves.toBe(updated)
    })

    it('rejects updates from other users', async () => {
      const record = makeComment()
      const metadata = new Metadata()
      metadata.add('user', faker.string.uuid())

      service.findById.mockResolvedValue(record)

      await expect(controller.update({ id: record.id, data: {} }, metadata)).rejects.toThrow('You are not allowed to modify this comment.')
      expect(service.update).not.toHaveBeenCalled()
    })
  })
})
