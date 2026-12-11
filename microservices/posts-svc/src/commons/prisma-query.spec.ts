import { likeToFilter, QueryTranslationError, toPrismaOrderBy, toPrismaSelect, toPrismaWhere } from './prisma-query'

describe('prisma-query', () => {
  describe('likeToFilter', () => {
    it.each([
      ['john', { equals: 'john' }],
      ['%john%', { contains: 'john' }],
      ['john%', { startsWith: 'john' }],
      ['%john', { endsWith: 'john' }],
      ['%', { endsWith: '' }]
    ])('translates %s', (pattern, expected) => {
      expect(likeToFilter(pattern, false)).toEqual(expected)
    })

    it('adds insensitive mode', () => {
      expect(likeToFilter('%a%', true)).toEqual({ contains: 'a', mode: 'insensitive' })
    })

    it('rejects wildcards in the middle of the pattern', () => {
      expect(() => likeToFilter('a%b', false)).toThrow(QueryTranslationError)
    })

    it('rejects non-string patterns', () => {
      expect(() => likeToFilter(1 as any, false)).toThrow('LIKE operators expect a string pattern.')
    })
  })

  describe('toPrismaWhere', () => {
    it('returns undefined for an empty where', () => {
      expect(toPrismaWhere(undefined)).toBeUndefined()
      expect(toPrismaWhere(null)).toBeUndefined()
    })

    it('rejects non-object where clauses', () => {
      expect(() => toPrismaWhere('x')).toThrow('The where clause must be an object.')
      expect(() => toPrismaWhere([1])).toThrow(QueryTranslationError)
    })

    it('keeps plain equality filters', () => {
      const date = new Date()

      expect(toPrismaWhere({ id: 'a', age: 3, deleted: null, at: date })).toEqual({ id: 'a', age: 3, deleted: null, at: date })
    })

    it('turns arrays into IN filters', () => {
      expect(toPrismaWhere({ id: ['a', 'b'] })).toEqual({ id: { in: ['a', 'b'] } })
    })

    it('translates comparison operators', () => {
      expect(
        toPrismaWhere({
          a: { _eq: 1 },
          b: { _gt: 1, _lt: 5 },
          c: { _gte: 1, _lte: 5 },
          d: { _in: [1] },
          e: { _notIn: [2] },
          f: { _startsWith: 'x' },
          g: { _endsWith: 'y' },
          h: { _substring: 'z' },
          i: { _is: null }
        })
      ).toEqual({
        a: { equals: 1 },
        b: { gt: 1, lt: 5 },
        c: { gte: 1, lte: 5 },
        d: { in: [1] },
        e: { notIn: [2] },
        f: { startsWith: 'x' },
        g: { endsWith: 'y' },
        h: { contains: 'z' },
        i: { equals: null }
      })
    })

    it('translates negations', () => {
      expect(toPrismaWhere({ a: { _ne: 1 }, b: { _not: null }, c: { _not: { _gt: 3 } } })).toEqual({ a: { not: 1 }, b: { not: null }, c: { not: { gt: 3 } } })
    })

    it('translates LIKE operators', () => {
      expect(toPrismaWhere({ a: { _like: 'x%' }, b: { _iLike: 'Y' }, c: { _notLike: '%z' }, d: { _notILike: '%w%' } })).toEqual({
        a: { startsWith: 'x' },
        b: { equals: 'Y', mode: 'insensitive' },
        c: { not: { endsWith: 'z' } },
        d: { not: { contains: 'w', mode: 'insensitive' } }
      })
    })

    it('translates ranges', () => {
      expect(toPrismaWhere({ a: { _between: [1, 5] }, b: { _notBetween: [2, 3] } })).toEqual({ a: { gte: 1, lte: 5 }, b: { not: { gte: 2, lte: 3 } } })
    })

    it('rejects malformed ranges', () => {
      expect(() => toPrismaWhere({ a: { _between: [1] } })).toThrow('_between expects a [from, to] pair.')
      expect(() => toPrismaWhere({ a: { _notBetween: 'x' } })).toThrow(QueryTranslationError)
    })

    it('combines several negations on one field with AND', () => {
      expect(toPrismaWhere({ a: { _notLike: 'x%', _notBetween: [1, 2] } })).toEqual({
        AND: [{ a: { not: { startsWith: 'x' } } }, { a: { not: { gte: 1, lte: 2 } } }]
      })
    })

    it('keeps an explicit _not next to a negated LIKE', () => {
      expect(toPrismaWhere({ a: { _ne: 'q', _notLike: 'x%' } })).toEqual({ AND: [{ a: { not: 'q' } }, { a: { not: { startsWith: 'x' } } }] })
    })

    it('appends field-level AND conditions to an explicit _and', () => {
      expect(toPrismaWhere({ _and: [{ b: 1 }], a: { _notLike: 'x%', _notILike: 'y%' } })).toEqual({
        AND: [{ b: 1 }, { a: { not: { startsWith: 'x' } } }, { a: { not: { startsWith: 'y', mode: 'insensitive' } } }]
      })
    })

    it('translates logical operators recursively', () => {
      expect(toPrismaWhere({ _or: [{ a: 1 }, { b: { _gt: 2 } }], _and: { c: 3 }, _not: { d: 4 } })).toEqual({
        OR: [{ a: 1 }, { b: { gt: 2 } }],
        AND: [{ c: 3 }],
        NOT: { d: 4 }
      })
    })

    it('keeps several NOT clauses as a list', () => {
      expect(toPrismaWhere({ _not: [{ a: 1 }, { b: 2 }] })).toEqual({ NOT: [{ a: 1 }, { b: 2 }] })
    })

    it('rejects unsupported operators', () => {
      expect(() => toPrismaWhere({ a: { _regexp: 'x' } })).toThrow('Unsupported operator: _regexp')
      expect(() => toPrismaWhere({ _col: 'x' })).toThrow('Unsupported operator: _col')
    })
  })

  describe('toPrismaSelect', () => {
    it('returns undefined when nothing is selected', () => {
      expect(toPrismaSelect()).toBeUndefined()
      expect(toPrismaSelect([])).toBeUndefined()
    })

    it('builds a select object', () => {
      expect(toPrismaSelect(['id', 'name'])).toEqual({ id: true, name: true })
    })
  })

  describe('toPrismaOrderBy', () => {
    it('returns an empty list without order', () => {
      expect(toPrismaOrderBy()).toEqual([])
    })

    it('normalizes the direction', () => {
      expect(toPrismaOrderBy([['createdAt', 'DESC'], ['name', 'asc'], ['age']])).toEqual([{ createdAt: 'desc' }, { name: 'asc' }, { age: 'asc' }])
    })

    it('rejects unknown directions', () => {
      expect(() => toPrismaOrderBy([['name', 'sideways']])).toThrow('Unsupported sort direction: sideways')
    })
  })
})
