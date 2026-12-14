import { describe, expect, it } from 'vitest'

import { faker } from '@faker-js/faker'

import { QueryUtils } from './query.utils'

describe('QueryUtils', () => {
  const utils = new QueryUtils()

  describe('search', () => {
    it('matches a substring, ignoring case', () => {
      expect(utils.search('name', 'jane')).toEqual({ name: { contains: 'jane', mode: 'insensitive' } })
    })

    it.each([undefined, ''])('is empty for %p', (q) => {
      expect(utils.search('name', q)).toBeUndefined()
    })
  })

  describe('where', () => {
    it('is empty without conditions', () => {
      expect(utils.where()).toBeUndefined()
      expect(utils.where(undefined, null, {})).toBeUndefined()
    })

    it('sends a single condition as it is', () => {
      const author = faker.string.uuid()

      expect(utils.where({ author }, undefined)).toBe(JSON.stringify({ author }))
    })

    it('combines several conditions with AND', () => {
      const author = faker.string.uuid()
      const where = { OR: [{ author: { equals: 'someone-else' } }] }

      expect(JSON.parse(utils.where({ author }, { title: { contains: 'x' } }, where))).toEqual({ AND: [{ author }, { title: { contains: 'x' } }, where] })
    })
  })

  describe('orderBy', () => {
    it('splits multi-field objects into one field per object', () => {
      expect(
        utils.orderBy([
          { name: 'asc', age: 'desc' },
          { createdAt: 'desc', updatedAt: null }
        ])
      ).toBe(JSON.stringify([{ name: 'asc' }, { age: 'desc' }, { createdAt: 'desc' }]))
    })

    it.each([[undefined], [null], [[]], [[{}]]])('is empty for %p', (orderBy) => {
      expect(utils.orderBy(orderBy)).toBeUndefined()
    })
  })

  describe('page', () => {
    it.each([0, -1, 101])('refuses a page size of %d', (size) => {
      expect(() => utils.page({ first: size })).toThrow('first and last must be between 1 and 100.')
      expect(() => utils.page({ last: size, before: 'cursor' })).toThrow('first and last must be between 1 and 100.')
    })

    const cursor = faker.string.alphanumeric(16)

    it('takes the first records', () => {
      expect(utils.page({ first: 10 })).toEqual({ take: 10 })
      expect(utils.page({ first: null })).toEqual({ take: undefined })
    })

    it('takes the first records after a cursor', () => {
      expect(utils.page({ first: 10, after: cursor })).toEqual({ take: 10, after: cursor })
      expect(utils.page({ after: cursor })).toEqual({ take: undefined, after: cursor })
    })

    it('takes the last records before a cursor', () => {
      expect(utils.page({ last: 5, before: cursor })).toEqual({ take: 5, before: cursor })
      expect(utils.page({ before: cursor })).toEqual({ take: undefined, before: cursor })
    })

    it.each([
      ['first and last', { first: 10, last: 5 }],
      ['first and before', { first: 10, before: 'cursor' }],
      ['last and after', { last: 5, after: 'cursor' }],
      ['after and before', { after: 'a', before: 'b' }],
      ['last without before', { last: 5 }]
    ])('refuses %s, rather than ignore some of them', (_, args) => {
      expect(() => utils.page(args)).toThrow('Page forward with first and after, or backward with last and before, not both.')
    })
  })

  it('builds findMany arguments', () => {
    const author = faker.string.uuid()

    expect(utils.findMany([{ author }, utils.search('title', 'x')], [{ title: 'desc' }], { first: 20 })).toEqual({
      where: JSON.stringify({ AND: [{ author }, { title: { contains: 'x', mode: 'insensitive' } }] }),
      orderBy: JSON.stringify([{ title: 'desc' }]),
      take: 20
    })
  })
})
