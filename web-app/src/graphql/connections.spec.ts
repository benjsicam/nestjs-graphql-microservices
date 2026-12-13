import { describe, expect, it } from 'vitest'

import { allNodes, appendNode, nextCursor, prependNode, toPage, type Page } from './connections'

const node = (id: string) => ({ id })
const page = (ids: string[], hasNextPage = false): Page<{ id: string }> => ({ nodes: ids.map(node), pageInfo: { endCursor: `after-${ids.at(-1)}`, hasNextPage } })
const pages = (...list: Page<{ id: string }>[]) => ({ pages: list, pageParams: list.map(() => undefined) })

describe('connections', () => {
  it('turns a connection into a page', () => {
    expect(toPage({ edges: [{ node: node('a') }], pageInfo: { endCursor: 'c', hasNextPage: true } })).toEqual({ nodes: [node('a')], pageInfo: { endCursor: 'c', hasNextPage: true } })
    expect(toPage(null)).toEqual({ nodes: [], pageInfo: { endCursor: '', hasNextPage: false } })
  })

  it('gives the cursor of the next page while there is one', () => {
    expect(nextCursor(page(['a'], true))).toBe('after-a')
    expect(nextCursor(page(['a']))).toBeUndefined()
  })

  it('lists the nodes of every page', () => {
    expect(allNodes(pages(page(['a'], true), page(['b'])))).toEqual([node('a'), node('b')])
    expect(allNodes(undefined)).toEqual([])
  })

  it('prepends a node it does not have', () => {
    const data = pages(page(['b'], true), page(['c']))

    expect(allNodes(prependNode(data, node('a')))).toEqual([node('a'), node('b'), node('c')])
    expect(prependNode(data, node('c'))).toBe(data)
    expect(prependNode(undefined, node('a'))).toBeUndefined()
  })

  it('appends a node to the last page, once every page is loaded', () => {
    const data = pages(page(['a']))

    expect(allNodes(appendNode(data, node('b')))).toEqual([node('a'), node('b')])
    expect(appendNode(data, node('a'))).toBe(data)
    expect(appendNode(undefined, node('b'))).toBeUndefined()

    const partial = pages(page(['a'], true))

    expect(appendNode(partial, node('b'))).toBe(partial)
  })
})
