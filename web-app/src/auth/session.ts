import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query'

import { request } from '../graphql/client'
import { isUnauthenticated } from '../graphql/errors'
import type { ViewerFieldsFragment } from '../graphql/generated/graphql'
import { LOGIN, LOGOUT, ME } from './auth.operations'

export type Viewer = ViewerFieldsFragment

/** The cache entry of the signed-in user: null when no one is. */
export const SESSION_QUERY_KEY = ['session'] as const

const fetchViewer = async (): Promise<Viewer | null> => {
  try {
    return (await request(ME)).me
  } catch (error) {
    if (isUnauthenticated(error)) return null

    throw error
  }
}

const isSessionQuery = ({ queryKey }: { queryKey: readonly unknown[] }): boolean => queryKey[0] === SESSION_QUERY_KEY[0]

/** Drops the cached data of the pages no one is looking at, which may have been another user's. */
const forgetOtherQueries = (queryClient: QueryClient): void => {
  queryClient.removeQueries({ predicate: (query) => !isSessionQuery(query) && !query.isActive() })
}

/** Shows the user as signed out, once they log out or the gateway says their session has ended. */
export const endSession = (queryClient: QueryClient): void => {
  queryClient.setQueryData(SESSION_QUERY_KEY, null)
  forgetOtherQueries(queryClient)
}

/** The signed-in user (null when no one is), and whether that is still being found out. */
export const useSession = (): { viewer: Viewer | null; isPending: boolean } => {
  const { data, isPending } = useQuery({ queryKey: SESSION_QUERY_KEY, queryFn: fetchViewer, staleTime: Infinity })

  return { viewer: data ?? null, isPending }
}

/** Updates the signed-in user after a change to their account. */
export const useSetViewer = (): ((viewer: Viewer) => void) => {
  const queryClient = useQueryClient()

  return (viewer) => queryClient.setQueryData(SESSION_QUERY_KEY, viewer)
}

export const useLogin = () => {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (data: { email: string; password: string }) => request(LOGIN, { data }),
    onSuccess: ({ login }) => {
      forgetOtherQueries(queryClient)
      queryClient.setQueryData(SESSION_QUERY_KEY, login.user ?? null)
    }
  })
}

export const useLogout = () => {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: () => request(LOGOUT),
    onSettled: () => endSession(queryClient)
  })
}
