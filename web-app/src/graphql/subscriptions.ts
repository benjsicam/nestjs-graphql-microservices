import { createClient, type Client } from 'graphql-ws'

import type { TypedDocumentString } from './generated/graphql'
import { GRAPHQL_PATH } from './graphql.constants'

const SECURE_PROTOCOL = 'https:'
const WEBSOCKET_PROTOCOLS = { SECURE: 'wss:', PLAIN: 'ws:' } as const

/** Reconnect attempts after the connection drops, waiting longer each time, before a subscription gives up. */
const RETRY_ATTEMPTS = 10

/** The WebSocket URL of the GraphQL endpoint on the page's own origin, which sends the auth cookies with the handshake. */
export const websocketUrl = ({ protocol, host }: Pick<Location, 'protocol' | 'host'>): string =>
  `${protocol === SECURE_PROTOCOL ? WEBSOCKET_PROTOCOLS.SECURE : WEBSOCKET_PROTOCOLS.PLAIN}//${host}${GRAPHQL_PATH}`

let client: Client | undefined

/** One connection for every subscription, opened with the first and closed after the last (graphql-ws's lazy mode). */
const subscriptionClient = (): Client => {
  client ??= createClient({ url: websocketUrl(window.location), lazy: true, retryAttempts: RETRY_ATTEMPTS, shouldRetry: () => true })

  return client
}

/** Subscribes to a GraphQL subscription, calling onData with each event's data. Returns the function that unsubscribes. */
export const subscribe = <TResult, TVariables>(document: TypedDocumentString<TResult, TVariables>, variables: TVariables, onData: (data: TResult) => void): (() => void) =>
  subscriptionClient().subscribe<TResult>(
    { query: document.toString(), variables: variables as Record<string, unknown> },
    {
      next: ({ data }) => {
        if (data) onData(data)
      },
      // A subscription is a live view of data the page has already loaded: losing it is not worth interrupting the user
      error: () => undefined,
      complete: () => undefined
    }
  )
