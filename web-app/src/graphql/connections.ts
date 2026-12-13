import type { InfiniteData } from '@tanstack/react-query'

import { graphql } from './generated'
import type { PageInfoFieldsFragment } from './generated/graphql'

// The lists of the app load Relay connections a page at a time (TanStack Query's infinite queries).

/** What a list needs of a connection's page info: where the next page starts. */
export const PAGE_INFO_FIELDS = graphql(`
  fragment PageInfoFields on PageInfo {
    endCursor
    hasNextPage
  }
`)

/** A page of a connection, as the lists keep it: the nodes and where the next page starts. */
export interface Page<TNode> {
  nodes: TNode[]
  pageInfo: PageInfoFieldsFragment
}

export const toPage = <TNode>(connection: { edges: { node: TNode }[]; pageInfo: PageInfoFieldsFragment } | null | undefined): Page<TNode> => ({
  nodes: connection?.edges.map(({ node }) => node) ?? [],
  pageInfo: connection?.pageInfo ?? { endCursor: '', hasNextPage: false }
})

/** The cursor after which the next page starts, or undefined after the last page. */
export const nextCursor = <TNode>({ pageInfo }: Page<TNode>): string | undefined => (pageInfo.hasNextPage ? pageInfo.endCursor : undefined)

/** The nodes of every loaded page of a list. */
export const allNodes = <TNode>(data: InfiniteData<Page<TNode>> | undefined): TNode[] => data?.pages.flatMap(({ nodes }) => nodes) ?? []

/** Adds a node at the top of a list's first page, unless the list already has it. */
export const prependNode = <TNode extends { id: string }>(data: InfiniteData<Page<TNode>, unknown> | undefined, node: TNode): InfiniteData<Page<TNode>, unknown> | undefined => {
  if (!data || allNodes(data).some(({ id }) => id === node.id)) return data

  const [first, ...rest] = data.pages

  return { ...data, pages: [{ ...first, nodes: [node, ...first.nodes] }, ...rest] }
}

/** Adds a node at the end of a list, unless the list already has it or more pages are yet to load (it will be on one). */
export const appendNode = <TNode extends { id: string }>(data: InfiniteData<Page<TNode>, unknown> | undefined, node: TNode): InfiniteData<Page<TNode>, unknown> | undefined => {
  if (!data || allNodes(data).some(({ id }) => id === node.id)) return data

  const last = data.pages[data.pages.length - 1]

  if (last.pageInfo.hasNextPage) return data

  return { ...data, pages: [...data.pages.slice(0, -1), { ...last, nodes: [...last.nodes, node] }] }
}
