import { describe, expect, it } from 'vitest'

import { DEFAULT_PAGE_SIZE, encodeCursor } from '../commons/cursor-pagination'
import { idLookup, idLookupConnection } from './id-lookup'

const A = '0193b7a8-0000-7000-8000-00000000000a'
const B = '0193b7a8-0000-7000-8000-00000000000b'

describe('idLookup', () => {
  it('finds the ids of a lookup by id, once each', () => {
    expect(idLookup({ where: { id: { in: [B, A, B] } }, take: 2 })).toEqual([B, A])
    expect(idLookup({ where: { id: { in: [A] } }, orderBy: [] })).toEqual([A])
    expect(idLookup({ where: { id: { in: [] } } })).toEqual([])
  })

  it('needs a page that holds every id', () => {
    expect(idLookup({ where: { id: { in: [A, B] } }, take: 1 })).toBeUndefined()
    expect(idLookup({ where: { id: { in: Array.from({ length: DEFAULT_PAGE_SIZE + 1 }, (_, index) => `${index}`) } } })).toBeUndefined()
  })

  it.each([
    ['no where', {}],
    ['another field', { where: { author: A } }],
    ['another condition too', { where: { id: { in: [A] }, author: A } }],
    ['another filter on the id', { where: { id: { in: [A], not: B } } }],
    ['an id equality', { where: { id: A } }],
    ['a list that is not one', { where: { id: { in: A } } }],
    ['ids that are not strings', { where: { id: { in: [1] } } }],
    ['a select', { where: { id: { in: [A] } }, select: { id: true } }],
    ['an order', { where: { id: { in: [A] } }, orderBy: [{ name: 'asc' }] }],
    ['a cursor after', { where: { id: { in: [A] } }, after: 'x' }],
    ['a cursor before', { where: { id: { in: [A] } }, before: 'x' }]
  ] as const)('is not a lookup with %s', (_, args) => {
    expect(idLookup(args as any)).toBeUndefined()
  })
})

describe('idLookupConnection', () => {
  it('pages the records in id order', () => {
    expect(idLookupConnection([{ id: B }, { id: A }])).toEqual({
      edges: [
        { node: { id: A }, cursor: encodeCursor(A) },
        { node: { id: B }, cursor: encodeCursor(B) }
      ],
      pageInfo: { startCursor: encodeCursor(A), endCursor: encodeCursor(B), hasNextPage: false, hasPreviousPage: false }
    })
    expect(idLookupConnection([{ id: A }, { id: B }]).edges.map(({ node }) => node.id)).toEqual([A, B])
  })

  it('pages nothing', () => {
    expect(idLookupConnection([])).toEqual({ edges: [], pageInfo: { startCursor: '', endCursor: '', hasNextPage: false, hasPreviousPage: false } })
  })
})
