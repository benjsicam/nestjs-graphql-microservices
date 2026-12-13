import { infiniteQueryOptions, queryOptions } from '@tanstack/react-query'

import { request } from '../graphql/client'
import { nextCursor, toPage } from '../graphql/connections'
import type { CommentFieldsFragment } from '../graphql/generated/graphql'
import { COMMENT_COUNT, POST_COMMENTS } from './comments.operations'

export type CommentItem = CommentFieldsFragment

/** How many comments a page of a post's comments loads. */
export const COMMENTS_PAGE_SIZE = 20

export const COMMENTS_QUERY_KEYS = {
  ofPost: (post: string) => ['comments', post] as const,
  list: (post: string) => [...COMMENTS_QUERY_KEYS.ofPost(post), 'list'] as const,
  count: (post: string) => [...COMMENTS_QUERY_KEYS.ofPost(post), 'count'] as const
}

export const postCommentsQuery = (post: string) =>
  infiniteQueryOptions({
    queryKey: COMMENTS_QUERY_KEYS.list(post),
    queryFn: async ({ pageParam }) => toPage((await request(POST_COMMENTS, { post, first: COMMENTS_PAGE_SIZE, after: pageParam })).comments),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: nextCursor
  })

export const commentCountQuery = (post: string) =>
  queryOptions({
    queryKey: COMMENTS_QUERY_KEYS.count(post),
    queryFn: async () => (await request(COMMENT_COUNT, { post })).commentCount
  })
