import type { CommentFieldsFragment, PostFieldsFragment } from '../graphql/generated/graphql'
import type { Viewer } from '../auth/session'

export const CREATED_AT = '2026-12-01T09:30:00.000Z'

export const viewer: Viewer = { id: 'user-1', name: 'Jane Writer', email: 'jane@example.com', age: 30, createdAt: CREATED_AT }

export const otherUser = { id: 'user-2', name: 'Rafa Reader' }

export const post = (id: string, overrides: Partial<PostFieldsFragment> = {}): PostFieldsFragment => ({
  id,
  title: `Post ${id}`,
  body: `The body of post ${id}.`,
  published: true,
  createdAt: CREATED_AT,
  updatedAt: CREATED_AT,
  author: { id: viewer.id, name: viewer.name },
  ...overrides
})

export const comment = (id: string, overrides: Partial<CommentFieldsFragment> = {}): CommentFieldsFragment => ({
  id,
  text: `Comment ${id}`,
  createdAt: CREATED_AT,
  updatedAt: CREATED_AT,
  author: { id: otherUser.id, name: otherUser.name },
  ...overrides
})

/** A Relay connection of nodes. */
export const connection = <TNode>(nodes: TNode[], hasNextPage = false, endCursor = 'cursor') => ({
  edges: nodes.map((node) => ({ node })),
  pageInfo: { endCursor, hasNextPage }
})
