import { beforeEach, describe, expect, it, vi, type Mocked } from 'vitest'

import { faker } from '@faker-js/faker'
import { Metadata } from '@grpc/grpc-js'
import { RpcException } from '@nestjs/microservices'

import { CommentsController } from './comments.controller'
import { ICommentsService } from './comments.interface'
import { CommentDto } from './comment.dto'

const makeComment = (overrides: Partial<CommentDto> = {}): CommentDto => ({ id: faker.string.uuid(), text: faker.lorem.sentence(), author: faker.string.uuid(), post: faker.string.uuid(), ...overrides })

describe('CommentsController', () => {
  let service: Mocked<ICommentsService>
  let controller: CommentsController

  beforeEach(() => {
    service = {
      findMany: vi.fn(),
      findUnique: vi.fn(),
      findFirst: vi.fn(),
      count: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      deleteMany: vi.fn(),
      setPostVisibility: vi.fn()
    }

    controller = new CommentsController(service)
  })

  describe('findMany', () => {
    it('decodes the query into Prisma arguments', async () => {
      const page = { edges: [{ node: makeComment(), cursor: 'c1' }], pageInfo: { startCursor: 'c1', endCursor: 'c1', hasNextPage: true, hasPreviousPage: false } }
      const where = { text: { contains: 'x', mode: 'insensitive' } }

      service.findMany.mockResolvedValue(page)

      const result = await controller.findMany({ select: ['text'], where: JSON.stringify(where), orderBy: '[{"createdAt":"desc"}]', take: 10, before: 'b', after: 'a' })

      expect(service.findMany).toHaveBeenCalledWith({ select: { text: true }, where, orderBy: [{ createdAt: 'desc' }], take: 10, before: 'b', after: 'a' })
      expect(result).toBe(page)
    })

    it('leaves out empty arguments', async () => {
      service.findMany.mockResolvedValue({ edges: [], pageInfo: { startCursor: '', endCursor: '', hasNextPage: false, hasPreviousPage: false } })

      await controller.findMany({ select: [], where: '', orderBy: '', take: 0, before: '', after: '' })

      expect(service.findMany).toHaveBeenCalledWith({ select: undefined, where: undefined, orderBy: undefined, take: 0, before: undefined, after: undefined })
    })
  })

  describe('findManyBatch', () => {
    const pageOf = (node: any) => ({ edges: [{ node, cursor: node.id }], pageInfo: { startCursor: node.id, endCursor: node.id, hasNextPage: false, hasPreviousPage: false } })

    it('runs the query once per value, scoped to it, and answers in the order of the values', async () => {
      const [first, second] = [makeComment(), makeComment()]
      const where = { published: true }

      service.findMany.mockImplementation(async ({ where: scoped }) => pageOf(scoped.AND[0].post === 'b' ? second : first))

      const result = await controller.findManyBatch({ query: { where: JSON.stringify(where), orderBy: '[{"createdAt":"desc"}]', take: 5 }, field: 'post', values: ['a', 'b'] })

      expect(service.findMany).toHaveBeenNthCalledWith(1, { select: undefined, where: { AND: [{ post: 'a' }, where] }, orderBy: [{ createdAt: 'desc' }], take: 5, before: undefined, after: undefined })
      expect(service.findMany).toHaveBeenNthCalledWith(2, { select: undefined, where: { AND: [{ post: 'b' }, where] }, orderBy: [{ createdAt: 'desc' }], take: 5, before: undefined, after: undefined })
      expect(result).toEqual({ results: [pageOf(first), pageOf(second)] })
    })

    it('answers no pages for no values', async () => {
      await expect(controller.findManyBatch({ field: 'post' })).resolves.toEqual({ results: [] })
      expect(service.findMany).not.toHaveBeenCalled()
    })

    it('rejects a batch without a field', async () => {
      await expect(controller.findManyBatch({ query: {}, field: '', values: ['a'] })).rejects.toThrow('The field argument is required.')
    })
  })

  describe('findUnique', () => {
    it('returns the record', async () => {
      const record = makeComment()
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
      const record = makeComment()
      service.findFirst.mockResolvedValue(record)

      await expect(controller.findFirst({ select: ['post'], where: JSON.stringify({ post: record.post }) })).resolves.toBe(record)
      expect(service.findFirst).toHaveBeenCalledWith({ select: { post: true }, where: { post: record.post } })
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

      await expect(controller.count({ where: '{"version":3}' })).resolves.toEqual({ count: 4 })
      expect(service.count).toHaveBeenCalledWith({ where: { version: 3 } })
    })
  })

  describe('create', () => {
    it('creates the record', async () => {
      const record = makeComment()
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
      const record = makeComment()
      const updated = makeComment({ id: record.id })

      service.findUnique.mockResolvedValue(record)
      service.update.mockResolvedValue(updated)

      await expect(controller.update({ id: record.id, data: { author: record.author } }, metadataFor(record.author))).resolves.toBe(updated)
      expect(service.update).toHaveBeenCalledWith(record.id, { author: record.author })
    })

    it('rejects updates from other users', async () => {
      const record = makeComment()

      service.findUnique.mockResolvedValue(record)

      await expect(controller.update({ id: record.id, data: {} }, metadataFor(faker.string.uuid()))).rejects.toThrow('You are not allowed to modify this comment.')
      expect(service.update).not.toHaveBeenCalled()
    })

    it('rejects updates without a user', async () => {
      service.findUnique.mockResolvedValue(makeComment())

      await expect(controller.update({ id: faker.string.uuid(), data: {} }, new Metadata())).rejects.toBeInstanceOf(RpcException)
    })

    it('throws NOT_FOUND for a missing record', async () => {
      service.findUnique.mockResolvedValue(null)

      await expect(controller.update({ id: faker.string.uuid(), data: {} }, metadataFor(faker.string.uuid()))).rejects.toThrow('Record not found.')
    })
  })

  describe('deleteMany', () => {
    it('wraps the deleted count in an object', async () => {
      service.deleteMany.mockResolvedValue(1)

      await expect(controller.deleteMany({ where: '{"id":"a"}' })).resolves.toEqual({ count: 1 })
      expect(service.deleteMany).toHaveBeenCalledWith({ where: { id: 'a' } })
    })
  })

  describe('setPostVisibility', () => {
    it('wraps the updated count in an object', async () => {
      service.setPostVisibility.mockResolvedValue(3)

      await expect(controller.setPostVisibility({ post: 'p', draft: true, author: 'u' })).resolves.toEqual({ count: 3 })
      expect(service.setPostVisibility).toHaveBeenCalledWith({ post: 'p', draft: true, author: 'u' })
    })

    it('reads a missing draft as false, as proto3 leaves it out', async () => {
      service.setPostVisibility.mockResolvedValue(0)

      await controller.setPostVisibility({ post: 'p', author: 'u' } as never)
      expect(service.setPostVisibility).toHaveBeenCalledWith({ post: 'p', draft: false, author: 'u' })
    })

    it('refuses a call without a post or an author', async () => {
      await expect(controller.setPostVisibility({ post: '', draft: true, author: 'u' })).rejects.toBeInstanceOf(RpcException)
      await expect(controller.setPostVisibility({ post: 'p', draft: true, author: '' })).rejects.toBeInstanceOf(RpcException)
      expect(service.setPostVisibility).not.toHaveBeenCalled()
    })
  })
})
