import { infiniteQueryOptions } from '@tanstack/react-query'

import { request } from '../graphql/client'
import { nextCursor, toPage, type Page } from '../graphql/connections'
import type { UserProfileQuery } from '../graphql/generated/graphql'
import { POSTS_PAGE_SIZE, type PostSummary } from '../posts/posts.queries'
import { USER_PROFILE } from './users.operations'

type UserProfile = Omit<UserProfileQuery['user'], 'posts'>

export const USERS_QUERY_KEYS = {
  profile: (id: string) => ['users', id] as const
}

/** The user comes with each page of their posts: the first page's is the one shown. */
export const userProfileQuery = (id: string) =>
  infiniteQueryOptions({
    queryKey: USERS_QUERY_KEYS.profile(id),
    queryFn: async ({ pageParam }): Promise<Page<PostSummary> & { user: UserProfile }> => {
      const { user } = await request(USER_PROFILE, { id, first: POSTS_PAGE_SIZE, after: pageParam })

      return { user, ...toPage(user.posts) }
    },
    initialPageParam: undefined as string | undefined,
    getNextPageParam: nextCursor
  })
