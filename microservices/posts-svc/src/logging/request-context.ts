import { AsyncLocalStorage } from 'node:async_hooks'
import { randomUUID } from 'node:crypto'

/** The metadata key (and HTTP header, at the gateway) that carries a request's correlation id between services. */
export const REQUEST_ID_KEY = 'x-request-id'

// Printable, without spaces, and short: the id comes from another process (in the end, from a client), and goes
// into every log line of the request
const VALID_REQUEST_ID = /^[\w.:-]{1,128}$/

export interface RequestContext {
  requestId: string
}

/** What is known of the request being handled, wherever in its asynchronous call chain the code runs. */
export const requestContext = new AsyncLocalStorage<RequestContext>()

/** The request id that came with a call, if it is usable, or a new one. */
export const requestIdFrom = (value: unknown): string => (typeof value === 'string' && VALID_REQUEST_ID.test(value) ? value : randomUUID())

/** The id of the request being handled, if any. */
export const currentRequestId = (): string | undefined => requestContext.getStore()?.requestId
