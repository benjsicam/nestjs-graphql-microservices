import { describe, expect, it } from 'vitest'

import { InvalidQueryError, MAX_BATCH_SIZE, requireWhere, toBatchWheres, toFindManyArgs, toOrderBy, toSelect, toWhere } from './query-args'

describe('query-args', () => {
  describe('toWhere', () => {
    it.each(['', undefined])('returns undefined for %p', (json) => {
      expect(toWhere(json)).toBeUndefined()
    })

    it('parses a Prisma where input', () => {
      const where = { name: { contains: 'jane', mode: 'insensitive' }, OR: [{ age: { gte: 18 } }] }

      expect(toWhere(JSON.stringify(where))).toEqual(where)
    })

    it('rejects invalid JSON', () => {
      expect(() => toWhere('{')).toThrow(new InvalidQueryError('The where argument is not valid JSON.'))
    })

    it.each(['[]', '"x"', 'null', '1'])('rejects %s', (json) => {
      expect(() => toWhere(json)).toThrow('The where argument must be an object.')
    })
  })

  describe('toOrderBy', () => {
    it('returns undefined when empty', () => {
      expect(toOrderBy(undefined)).toBeUndefined()
    })

    it('parses a list of sort objects', () => {
      expect(toOrderBy('[{"createdAt":"desc"},{"name":"asc"}]')).toEqual([{ createdAt: 'desc' }, { name: 'asc' }])
    })

    it('wraps a single sort object in a list', () => {
      expect(toOrderBy('{"createdAt":"desc"}')).toEqual([{ createdAt: 'desc' }])
    })

    it('rejects invalid JSON', () => {
      expect(() => toOrderBy('[')).toThrow('The orderBy argument is not valid JSON.')
    })

    it.each(['"createdAt"', '["createdAt"]', '[null]'])('rejects %s', (json) => {
      expect(() => toOrderBy(json)).toThrow('The orderBy argument must be an object or a list of objects.')
    })
  })

  describe('toSelect', () => {
    it('builds a select from field names', () => {
      expect(toSelect(['id', 'name'])).toEqual({ id: true, name: true })
    })

    it.each([[undefined], [[]]])('returns undefined for %p', (fields) => {
      expect(toSelect(fields)).toBeUndefined()
    })
  })

  describe('requireWhere', () => {
    it('returns a non-empty where', () => {
      expect(requireWhere({ id: 'a' })).toEqual({ id: 'a' })
    })

    it.each([undefined, {}])('rejects %p', (where) => {
      expect(() => requireWhere(where)).toThrow('A where argument is required.')
    })
  })

  describe('toFindManyArgs', () => {
    it('decodes the query', () => {
      expect(toFindManyArgs({ select: ['title'], where: '{"title":"x"}', orderBy: '[{"createdAt":"desc"}]', take: 10, before: 'b', after: 'a' })).toEqual({
        select: { title: true },
        where: { title: 'x' },
        orderBy: [{ createdAt: 'desc' }],
        take: 10,
        before: 'b',
        after: 'a'
      })
    })

    it('leaves out empty arguments', () => {
      expect(toFindManyArgs({ select: [], where: '', orderBy: '', take: 0, before: '', after: '' })).toEqual({ select: undefined, where: undefined, orderBy: undefined, take: 0, before: undefined, after: undefined })
      expect(toFindManyArgs()).toEqual({ select: undefined, where: undefined, orderBy: undefined, take: undefined, before: undefined, after: undefined })
    })
  })

  describe('toBatchWheres', () => {
    it('scopes the where to each value, in order', () => {
      expect(toBatchWheres('author', ['a', 'b'], { title: 'x' })).toEqual([{ AND: [{ author: 'a' }, { title: 'x' }] }, { AND: [{ author: 'b' }, { title: 'x' }] }])
    })

    it('uses the field alone without a where', () => {
      expect(toBatchWheres('author', ['a'])).toEqual([{ author: 'a' }])
    })

    it('returns nothing for no values', () => {
      expect(toBatchWheres('author')).toEqual([])
    })

    it('requires a field', () => {
      expect(() => toBatchWheres('', ['a'])).toThrow(InvalidQueryError)
    })

    it('takes at most MAX_BATCH_SIZE values', () => {
      const values = Array.from({ length: MAX_BATCH_SIZE + 1 }, (_, index) => String(index))

      expect(() => toBatchWheres('author', values)).toThrow(`A batch takes at most ${MAX_BATCH_SIZE} values.`)
      expect(toBatchWheres('author', values.slice(1))).toHaveLength(MAX_BATCH_SIZE)
    })
  })
})
