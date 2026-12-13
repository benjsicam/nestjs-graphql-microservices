import { infiniteQueryOptions, queryOptions } from '@tanstack/react-query'

import { request } from '../graphql/client'
import { nextCursor, toPage } from '../graphql/connections'
import type { PostFieldsFragment } from '../graphql/generated/graphql'
import { FEED, MY_POSTS, POST } from './posts.operations'

export type PostSummary = PostFieldsFragment

/** How many posts a page of a list loads. */
export const POSTS_PAGE_SIZE = 10

export const POSTS_QUERY_KEYS = {
  all: ['posts'] as const,
  feed: (q: string) => [...POSTS_QUERY_KEYS.all, 'feed', q] as const,
  mine: () => [...POSTS_QUERY_KEYS.all, 'mine'] as const,
  detail: (id: string) => [...POSTS_QUERY_KEYS.all, 'detail', id] as const
}

export const feedQuery = (q: string) =>
  infiniteQueryOptions({
    queryKey: POSTS_QUERY_KEYS.feed(q),
    queryFn: async ({ pageParam }) => toPage((await request(FEED, { first: POSTS_PAGE_SIZE, after: pageParam, q: q || null })).posts),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: nextCursor
  })

export const myPostsQuery = () =>
  infiniteQueryOptions({
    queryKey: POSTS_QUERY_KEYS.mine(),
    queryFn: async ({ pageParam }) => toPage((await request(MY_POSTS, { first: POSTS_PAGE_SIZE, after: pageParam })).myPosts),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: nextCursor
  })

export const postQuery = (id: string) =>
  queryOptions({
    queryKey: POSTS_QUERY_KEYS.detail(id),
    queryFn: async () => (await request(POST, { id })).post
  })
