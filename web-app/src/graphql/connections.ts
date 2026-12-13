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
export const allNodes = <TNode extends { id: string }>(data: InfiniteData<Page<TNode>> | undefined): TNode[] => {
  const nodes = data?.pages.flatMap((page) => page.nodes) ?? []
  const lastIndexes = new Map(nodes.map(({ id }, index) => [id, index]))

  // A node added at the end of the loaded pages (see appendNode) comes again on a later page: it shows where that is
  return nodes.filter(({ id }, index) => lastIndexes.get(id) === index)
}

/** Adds a node at the top of a list's first page, unless the list already has it. */
export const prependNode = <TNode extends { id: string }>(data: InfiniteData<Page<TNode>, unknown> | undefined, node: TNode): InfiniteData<Page<TNode>, unknown> | undefined => {
  if (!data || allNodes(data).some(({ id }) => id === node.id)) return data

  const [first, ...rest] = data.pages

  return { ...data, pages: [{ ...first, nodes: [node, ...first.nodes] }, ...rest] }
}

/**
 * Adds a node at the end of the loaded pages, unless the list already has it, so that it shows at once even while
 * older pages are yet to load. If a later page brings it again, the list shows it there (see allNodes).
 */
export const appendNode = <TNode extends { id: string }>(data: InfiniteData<Page<TNode>, unknown> | undefined, node: TNode): InfiniteData<Page<TNode>, unknown> | undefined => {
  if (!data || allNodes(data).some(({ id }) => id === node.id)) return data

  const last = data.pages[data.pages.length - 1]

  return { ...data, pages: [...data.pages.slice(0, -1), { ...last, nodes: [...last.nodes, node] }] }
}
