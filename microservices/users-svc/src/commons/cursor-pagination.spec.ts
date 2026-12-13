import { beforeEach, describe, expect, it, vi, type Mock } from 'vitest'

import { DEFAULT_PAGE_SIZE, decodeCursor, encodeCursor, InvalidCursorError, paginate } from './cursor-pagination'

type Row = { id: string; name?: string }

const rows = (...ids: string[]): Row[] => ids.map((id) => ({ id }))

describe('cursor-pagination', () => {
  describe('cursors', () => {
    it('round-trips an id', () => {
      expect(decodeCursor(encodeCursor('abc'))).toBe('abc')
    })

    it.each(['not-base64!!', Buffer.from('{"id":1}').toString('base64url'), Buffer.from('{}').toString('base64url'), Buffer.from('[]').toString('base64url')])('rejects %s', (cursor) => {
      expect(() => decodeCursor(cursor)).toThrow(InvalidCursorError)
    })
  })

  describe('paginate', () => {
    let findMany: Mock

    beforeEach(() => {
      findMany = vi.fn()
    })

    it('fetches the first page with an id tie-breaker', async () => {
      findMany.mockResolvedValue(rows('a', 'b', 'c'))

      const result = await paginate({ findMany }, { where: { x: 1 }, orderBy: [{ name: 'desc' }], take: 2 })

      expect(findMany).toHaveBeenCalledWith({ where: { x: 1 }, select: undefined, orderBy: [{ name: 'desc' }, { id: 'asc' }], take: 3 })
      expect(result.edges.map(({ node }) => node.id)).toEqual(['a', 'b'])
      expect(result.pageInfo).toEqual({ startCursor: encodeCursor('a'), endCursor: encodeCursor('b'), hasNextPage: true, hasPreviousPage: false })
    })

    it('does not add a second id ordering and always selects the id', async () => {
      findMany.mockResolvedValue(rows('a'))

      const result = await paginate({ findMany }, { select: { name: true }, orderBy: [{ id: 'desc' }], take: 2 })

      expect(findMany).toHaveBeenCalledWith({ where: undefined, select: { name: true, id: true }, orderBy: [{ id: 'desc' }], take: 3 })
      expect(result.pageInfo.hasNextPage).toBe(false)
    })

    it.each([undefined, 0])('fetches a default-sized page when take is %p', async (take) => {
      findMany.mockResolvedValue([])

      await paginate({ findMany }, { take })

      expect(findMany).toHaveBeenCalledWith(expect.objectContaining({ take: DEFAULT_PAGE_SIZE + 1 }))
    })

    it('pages forward from a cursor', async () => {
      findMany.mockResolvedValue(rows('c', 'd'))

      const result = await paginate({ findMany }, { take: 2, after: encodeCursor('b') })

      expect(findMany).toHaveBeenCalledWith(expect.objectContaining({ cursor: { id: 'b' }, skip: 1, take: 3, orderBy: [{ id: 'asc' }] }))
      expect(result.edges.map(({ node }) => node.id)).toEqual(['c', 'd'])
      expect(result.pageInfo.hasNextPage).toBe(false)
      expect(result.pageInfo.hasPreviousPage).toBe(true)
    })

    it('pages backward from a cursor', async () => {
      findMany.mockResolvedValue(rows('a', 'b', 'c'))

      const result = await paginate({ findMany }, { take: 2, before: encodeCursor('d') })

      expect(findMany).toHaveBeenCalledWith(expect.objectContaining({ cursor: { id: 'd' }, skip: 1, take: -3 }))
      expect(result.edges.map(({ node }) => node.id)).toEqual(['b', 'c'])
      expect(result.pageInfo.hasNextPage).toBe(true)
      expect(result.pageInfo.hasPreviousPage).toBe(true)
    })

    it('reports no previous page at the start when paging backward', async () => {
      findMany.mockResolvedValue(rows('a'))

      const result = await paginate({ findMany }, { take: 2, before: encodeCursor('b') })

      expect(result.edges.map(({ node }) => node.id)).toEqual(['a'])
      expect(result.pageInfo.hasPreviousPage).toBe(false)
    })

    it('returns empty cursors for an empty page', async () => {
      findMany.mockResolvedValue([])

      const result = await paginate({ findMany }, { take: 2 })

      expect(result).toEqual({ edges: [], pageInfo: { startCursor: '', endCursor: '', hasNextPage: false, hasPreviousPage: false } })
    })
  })
})
