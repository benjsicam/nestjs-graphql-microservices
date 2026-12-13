import { beforeEach, describe, expect, it, vi, type Mocked } from 'vitest'

import { faker } from '@faker-js/faker'
import { Metadata } from '@grpc/grpc-js'
import { RpcException } from '@nestjs/microservices'

import { PostsController } from './posts.controller'
import { IPostsService } from './posts.interface'
import { PostDto } from './post.dto'

const makePost = (overrides: Partial<PostDto> = {}): PostDto => ({ id: faker.string.uuid(), title: faker.lorem.sentence(), body: faker.lorem.paragraph(), published: true, author: faker.string.uuid(), ...overrides })

describe('PostsController', () => {
  let service: Mocked<IPostsService>
  let controller: PostsController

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

    controller = new PostsController(service)
  })

  describe('findMany', () => {
    it('decodes the query into Prisma arguments', async () => {
      const page = { edges: [{ node: makePost(), cursor: 'c1' }], pageInfo: { startCursor: 'c1', endCursor: 'c1', hasNextPage: true, hasPreviousPage: false } }
      const where = { title: { contains: 'x', mode: 'insensitive' } }

      service.findMany.mockResolvedValue(page)

      const result = await controller.findMany({ select: ['title'], where: JSON.stringify(where), orderBy: '[{"createdAt":"desc"}]', take: 10, before: 'b', after: 'a' })

      expect(service.findMany).toHaveBeenCalledWith({ select: { title: true }, where, orderBy: [{ createdAt: 'desc' }], take: 10, before: 'b', after: 'a' })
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
      const [first, second] = [makePost(), makePost()]
      const where = { published: true }

      service.findMany.mockImplementation(async ({ where: scoped }) => pageOf(scoped.AND[0].author === 'b' ? second : first))

      const result = await controller.findManyBatch({ query: { where: JSON.stringify(where), orderBy: '[{"createdAt":"desc"}]', take: 5 }, field: 'author', values: ['a', 'b'] })

      expect(service.findMany).toHaveBeenNthCalledWith(1, { select: undefined, where: { AND: [{ author: 'a' }, where] }, orderBy: [{ createdAt: 'desc' }], take: 5, before: undefined, after: undefined })
      expect(service.findMany).toHaveBeenNthCalledWith(2, { select: undefined, where: { AND: [{ author: 'b' }, where] }, orderBy: [{ createdAt: 'desc' }], take: 5, before: undefined, after: undefined })
      expect(result).toEqual({ results: [pageOf(first), pageOf(second)] })
    })

    it('answers no pages for no values', async () => {
      await expect(controller.findManyBatch({ field: 'author' })).resolves.toEqual({ results: [] })
      expect(service.findMany).not.toHaveBeenCalled()
    })

    it('rejects a batch without a field', async () => {
      await expect(controller.findManyBatch({ query: {}, field: '', values: ['a'] })).rejects.toThrow('The field argument is required.')
    })
  })

  describe('findUnique', () => {
    it('returns the record', async () => {
      const record = makePost()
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
      const record = makePost()
      service.findFirst.mockResolvedValue(record)

      await expect(controller.findFirst({ select: ['body'], where: JSON.stringify({ body: record.body }) })).resolves.toBe(record)
      expect(service.findFirst).toHaveBeenCalledWith({ select: { body: true }, where: { body: record.body } })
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

      service.findUnique.mockResolvedValue(record)
      service.update.mockResolvedValue(updated)

      await expect(controller.update({ id: record.id, data: { author: record.author } }, metadataFor(record.author))).resolves.toBe(updated)
      expect(service.update).toHaveBeenCalledWith(record.id, { author: record.author })
    })

    it('rejects updates from other users', async () => {
      const record = makePost()

      service.findUnique.mockResolvedValue(record)

      await expect(controller.update({ id: record.id, data: {} }, metadataFor(faker.string.uuid()))).rejects.toThrow('You are not allowed to modify this post.')
      expect(service.update).not.toHaveBeenCalled()
    })

    it('rejects updates without a user', async () => {
      service.findUnique.mockResolvedValue(makePost())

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
})
