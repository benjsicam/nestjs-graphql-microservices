import { describe, expect, it } from 'vitest'

import { InvalidQueryError, requireWhere, toOrderBy, toSelect, toWhere } from './query-args'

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
})
