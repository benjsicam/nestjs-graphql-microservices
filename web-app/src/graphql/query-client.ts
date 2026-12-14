import { MutationCache, QueryCache, QueryClient } from '@tanstack/react-query'

import { GraphQLRequestError, isUnauthenticated } from './errors'

/** How long fetched data counts as fresh, so that going back to a page shows it without a refetch. */
const STALE_TIME_MS = 30_000

/** A network failure is retried this many times; an answer from the gateway, which would not change, is not. */
const NETWORK_RETRIES = 2

const isNetworkFailure = (error: unknown): boolean => error instanceof GraphQLRequestError && error.errors.length === 0

/**
 * The client that caches the GraphQL data. `onUnauthenticated` runs when an operation is refused because the session
 * has ended (and could not be refreshed), so that the app shows the user as logged out.
 */
export const createQueryClient = (onUnauthenticated: (client: QueryClient) => void = () => undefined): QueryClient => {
  const handleError = (error: unknown): void => {
    if (isUnauthenticated(error)) onUnauthenticated(queryClient)
  }

  const queryClient: QueryClient = new QueryClient({
    queryCache: new QueryCache({ onError: handleError }),
    mutationCache: new MutationCache({ onError: handleError }),
    defaultOptions: {
      queries: {
        staleTime: STALE_TIME_MS,
        retry: (failureCount, error) => isNetworkFailure(error) && failureCount < NETWORK_RETRIES
      }
    }
  })

  return queryClient
}
