import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query'
import { useNavigate } from 'react-router'

import { ROUTES } from '../app/routes.constants'
import { request } from '../graphql/client'
import { isUnauthenticated } from '../graphql/errors'
import type { ViewerFieldsFragment } from '../graphql/generated/graphql'
import { LOGIN, LOGOUT, ME } from './auth.operations'

/** The signed-in user. The API shows a user's email only to themselves, so the viewer always has theirs. */
export type Viewer = Omit<ViewerFieldsFragment, 'email'> & { email: string }

const asViewer = (user: ViewerFieldsFragment): Viewer => ({ ...user, email: user.email ?? '' })

/** The cache entry of the signed-in user: null when no one is. */
export const SESSION_QUERY_KEY = ['session'] as const

/**
 * How long the signed-in user counts as known. After that, the session is checked again when a page asks for it or
 * the window regains focus, so that one ended elsewhere (a logout on another tab, a password change on another device)
 * shows without waiting for a request to fail.
 */
const SESSION_STALE_TIME_MS = 5 * 60_000

const fetchViewer = async (): Promise<Viewer | null> => {
  try {
    return asViewer((await request(ME)).me)
  } catch (error) {
    if (isUnauthenticated(error)) return null

    throw error
  }
}

const isSessionQuery = ({ queryKey }: { queryKey: readonly unknown[] }): boolean => queryKey[0] === SESSION_QUERY_KEY[0]

/**
 * Drops every cached result but the session's, which may have been another user's. Removing a query does not refetch
 * it: a public page still on screen loads its data again, and a private one is replaced by the login page.
 */
const forgetOtherQueries = (queryClient: QueryClient): void => {
  queryClient.removeQueries({ predicate: (query) => !isSessionQuery(query) })
}

/** Shows the user as signed out, once they log out or the gateway says their session has ended. */
export const endSession = (queryClient: QueryClient): void => {
  queryClient.setQueryData(SESSION_QUERY_KEY, null)
  forgetOtherQueries(queryClient)
}

/**
 * The signed-in user (null when no one is), whether that is still being found out, and the error that kept it from
 * being found out (the gateway could not be reached), which is not the same as no one being signed in. A signed-in
 * user whose check fails stays signed in; a signed-out one gets the error, not the signed-out pages, since they may
 * have logged in elsewhere meanwhile.
 */
export const useSession = () => {
  const { data, isPending, error, refetch } = useQuery({ queryKey: SESSION_QUERY_KEY, queryFn: fetchViewer, staleTime: SESSION_STALE_TIME_MS })

  return { viewer: data ?? null, isPending, error: data ? null : error, retry: () => void refetch() }
}

/** Updates the signed-in user after a change to their account. */
export const useSetViewer = (): ((viewer: ViewerFieldsFragment) => void) => {
  const queryClient = useQueryClient()

  // Unless the session has ended meanwhile: an update that answers after a logout does not sign the user back in
  return (viewer) => queryClient.setQueryData<Viewer | null>(SESSION_QUERY_KEY, (current) => (current ? asViewer(viewer) : current))
}

export const useLogin = () => {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (data: { email: string; password: string }) => request(LOGIN, { data }),
    onSuccess: async ({ login }) => {
      // A session check sent before the login would answer that no one is signed in, over the user who just did
      await queryClient.cancelQueries({ queryKey: SESSION_QUERY_KEY })
      forgetOtherQueries(queryClient)
      queryClient.setQueryData(SESSION_QUERY_KEY, login.user ? asViewer(login.user) : null)
    }
  })
}

/**
 * Logs out, then shows the home page signed out: home first, so that a private page being left does not send the user
 * to log in. Only once the gateway has revoked the session and cleared the cookies: until then the user is signed in.
 */
export const useLogout = () => {
  const queryClient = useQueryClient()
  const navigate = useNavigate()

  return useMutation({
    mutationFn: () => request(LOGOUT),
    onSuccess: async () => {
      // Committed at once (flushSync): the session must not end while the private page is still on screen
      await navigate(ROUTES.HOME, { flushSync: true })
      endSession(queryClient)
    }
  })
}
