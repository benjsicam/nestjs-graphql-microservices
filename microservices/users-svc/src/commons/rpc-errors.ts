import { status } from '@grpc/grpc-js'
import { RpcException } from '@nestjs/microservices'

import { InvalidQueryError } from './query-args'
import { InvalidCursorError } from './cursor-pagination'
import { CacheUnavailableError } from '../cache/entity-cache'
import { ERROR_MESSAGES } from './error-messages'

const rpcException = (code: status, message: string): RpcException => new RpcException({ code, message })

export const notFound = (): RpcException => rpcException(status.NOT_FOUND, ERROR_MESSAGES.RECORD_NOT_FOUND)

const UNAVAILABLE: [status, string] = [status.UNAVAILABLE, ERROR_MESSAGES.SERVICE_UNAVAILABLE]
const INVALID_DATA: [status, string] = [status.INVALID_ARGUMENT, ERROR_MESSAGES.INVALID_DATA]

/**
 * The Prisma errors (https://www.prisma.io/docs/orm/reference/error-reference) that have a gRPC status of their own.
 * The messages are the services' own, since Prisma's name tables, columns and values.
 */
const PRISMA_ERRORS: Record<string, [status, string]> = {
  P2025: [status.NOT_FOUND, ERROR_MESSAGES.RECORD_NOT_FOUND],
  P2002: [status.ALREADY_EXISTS, ERROR_MESSAGES.RECORD_EXISTS],
  P2003: [status.FAILED_PRECONDITION, ERROR_MESSAGES.RELATED_RECORD_MISSING],
  P2014: [status.FAILED_PRECONDITION, ERROR_MESSAGES.RELATION_VIOLATION],
  P2000: INVALID_DATA,
  P2005: INVALID_DATA,
  P2006: INVALID_DATA,
  P2007: INVALID_DATA,
  P2011: INVALID_DATA,
  P2012: INVALID_DATA,
  P2019: INVALID_DATA,
  P2020: INVALID_DATA,
  P2023: INVALID_DATA,
  P2034: [status.ABORTED, ERROR_MESSAGES.CONFLICTING_CHANGE],
  // The database cannot be reached, is out of connections or timed out
  P1001: UNAVAILABLE,
  P1002: UNAVAILABLE,
  P1008: UNAVAILABLE,
  P1017: UNAVAILABLE,
  P2024: UNAVAILABLE,
  P2037: UNAVAILABLE
}

/** The statuses of errors the caller made (rather than the service), which are logged as warnings, without a stack. */
export const CLIENT_ERRORS: ReadonlySet<status> = new Set([status.CANCELLED, status.INVALID_ARGUMENT, status.NOT_FOUND, status.ALREADY_EXISTS, status.PERMISSION_DENIED, status.FAILED_PRECONDITION, status.ABORTED, status.OUT_OF_RANGE, status.UNAUTHENTICATED])

/** The gRPC status code of an RpcException. */
export const codeOf = (exception: RpcException): status => (exception.getError() as { code: status }).code

/**
 * Turns any error into the RpcException the caller gets: query errors and invalid Prisma arguments are
 * INVALID_ARGUMENT, known Prisma errors get their own status, a write the cache held back is UNAVAILABLE, and anything else is INTERNAL, with a message that
 * tells nothing of the service's internals (the error itself is logged, see RpcLoggingInterceptor).
 */
export function toRpcError(error: unknown): RpcException {
  if (error instanceof RpcException) return error

  if (error instanceof InvalidQueryError || error instanceof InvalidCursorError) {
    return rpcException(status.INVALID_ARGUMENT, error.message)
  }

  // A write that could not uncache what it changes did not happen, and can be retried
  if (error instanceof CacheUnavailableError) return rpcException(...UNAVAILABLE)

  const { name, code } = (error ?? {}) as { name?: string; code?: string }

  if (name === 'PrismaClientValidationError') return rpcException(status.INVALID_ARGUMENT, ERROR_MESSAGES.INVALID_QUERY)

  if (name === 'PrismaClientKnownRequestError' && code && PRISMA_ERRORS[code]) return rpcException(...PRISMA_ERRORS[code])

  if (name === 'PrismaClientInitializationError') return rpcException(...UNAVAILABLE)

  return rpcException(status.INTERNAL, ERROR_MESSAGES.INTERNAL_ERROR)
}
