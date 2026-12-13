import { Interceptor, InterceptingCall } from '@grpc/grpc-js'

import { currentRequestId, REQUEST_ID_KEY } from '../logging/request-context'

/** The metadata key that carries the id of the user making a change, for the microservices to check ownership. */
export const USER_METADATA_KEY = 'user'

/** How long a call to a microservice may take, unless GRPC_TIMEOUT_MS says otherwise. */
export const DEFAULT_TIMEOUT_MS = 10_000

/** Sends the id of the request being handled in each call's metadata, so that the microservice logs it too. */
export const requestIdInterceptor: Interceptor = (options, nextCall) =>
  new InterceptingCall(nextCall(options), {
    start(metadata, listener, next) {
      const requestId = currentRequestId()

      if (requestId) metadata.set(REQUEST_ID_KEY, requestId)

      next(metadata, listener)
    }
  })

/**
 * Gives each call a deadline, so that a microservice that hangs fails the request with DEADLINE_EXCEEDED (logged, and
 * masked for the client) instead of keeping it open.
 */
export const deadlineInterceptor =
  (timeoutMs: number): Interceptor =>
  (options, nextCall) =>
    new InterceptingCall(nextCall({ ...options, deadline: options.deadline ?? Date.now() + timeoutMs }))

/** GRPC_TIMEOUT_MS, if it is a positive number of milliseconds, or DEFAULT_TIMEOUT_MS. */
export const grpcTimeout = (value?: string): number => (Number(value) > 0 ? Number(value) : DEFAULT_TIMEOUT_MS)

/** The channel options of the clients of the microservices: request ids in the metadata, and deadlines. */
export const grpcChannelOptions = (timeout?: string): Record<string, unknown> => ({
  interceptors: [requestIdInterceptor, deadlineInterceptor(grpcTimeout(timeout))]
})
