import { status } from '@grpc/grpc-js'
import { HttpException } from '@nestjs/common'
import { SpanStatusCode, trace } from '@opentelemetry/api'
import { GraphQLError } from 'graphql'
import { maskError as maskUnexpectedError } from 'graphql-yoga'
import { PinoLogger } from 'nestjs-pino'
import { Logger } from 'pino'

import { currentRequestId } from '../logging/request-context'

/** The `extensions.code` of the errors clients see. */
export const ERROR_CODES = {
  BAD_REQUEST: 'BAD_REQUEST',
  BAD_USER_INPUT: 'BAD_USER_INPUT',
  CONFLICT: 'CONFLICT',
  FORBIDDEN: 'FORBIDDEN',
  NOT_FOUND: 'NOT_FOUND',
  TOO_MANY_REQUESTS: 'TOO_MANY_REQUESTS',
  UNAUTHENTICATED: 'UNAUTHENTICATED'
} as const

/** The messages of the errors the gateway itself shows clients. */
export const ERROR_MESSAGES = {
  EMAIL_TAKEN: 'Email taken',
  INVALID_RESET_LINK: 'This password reset link is invalid or has expired.',
  LOGIN_FAILED: 'Unable to login',
  PAGE_SIZE_OUT_OF_RANGE: (max: number): string => `first and last must be between 1 and ${max}.`,
  PAGE_ARGS_MIXED: 'Page forward with first and after, or backward with last and before, not both.',
  PASSWORD_TOO_LONG: 'Password must be at most 72 bytes.',
  PASSWORD_TOO_SHORT: 'Password must be at least 8 characters.',
  POST_NOT_FOUND: 'Post not found.',
  RECORD_NOT_FOUND: 'Record not found.',
  RESET_PASSWORD_FAILED: 'Error resetting password. Kindly check your passwords.',
  TOO_MANY_ATTEMPTS: 'Too many attempts. Try again later.',
  UPDATE_EMAIL_FAILED: 'Error updating email. Kindly check the email or password provided',
  UPDATE_PASSWORD_FAILED: 'Error updating password. Kindly check your passwords.'
} as const

/**
 * The gRPC statuses the microservices answer for a client's mistake, with a message meant for the client (in the
 * error's `details`): an invalid where/orderBy or cursor, a record that does not exist, another user's record, a
 * duplicate, a related record that does not exist, a conflicting change.
 */
const GRPC_CODES: Record<number, string> = {
  [status.INVALID_ARGUMENT]: ERROR_CODES.BAD_USER_INPUT,
  [status.NOT_FOUND]: ERROR_CODES.NOT_FOUND,
  [status.PERMISSION_DENIED]: ERROR_CODES.FORBIDDEN,
  [status.ALREADY_EXISTS]: ERROR_CODES.CONFLICT,
  [status.FAILED_PRECONDITION]: ERROR_CODES.BAD_USER_INPUT,
  [status.ABORTED]: ERROR_CODES.CONFLICT
}

const HTTP_CODES: Record<number, string> = {
  400: ERROR_CODES.BAD_REQUEST,
  401: ERROR_CODES.UNAUTHENTICATED,
  403: ERROR_CODES.FORBIDDEN,
  404: ERROR_CODES.NOT_FOUND
}

/** An error caused by what the client sent, shown to it as is. */
export const userInputError = (message: string): GraphQLError => new GraphQLError(message, { extensions: { code: ERROR_CODES.BAD_USER_INPUT } })

/** A record that does not exist, as the microservices' NOT_FOUND shows it to clients. */
export const notFoundError = (): GraphQLError => new GraphQLError(ERROR_MESSAGES.RECORD_NOT_FOUND, { extensions: { code: ERROR_CODES.NOT_FOUND } })

/** Whether an error is a microservice's answer that the record does not exist. */
export const isNotFound = (error: unknown): boolean => (error as { code?: number } | undefined)?.code === status.NOT_FOUND

/**
 * For a write that a unique field may refuse (ALREADY_EXISTS, from the database's unique index): turns that refusal into
 * `error`, and lets any other error through. The check before the write answers most requests; this answers the ones
 * that raced it.
 */
export const ifAlreadyExists =
  (replacement: GraphQLError) =>
  (error: unknown): never => {
    if ((error as { code?: number } | undefined)?.code === status.ALREADY_EXISTS) throw replacement

    throw error
  }

/**
 * For a call whose record may not exist: turns the microservice's NOT_FOUND into `value`, and lets any other error
 * (the microservice is down, times out, fails) through, to be logged and answered as an unexpected error.
 */
export const ifNotFound =
  <T>(value: T) =>
  (error: unknown): T => {
    if (isNotFound(error)) return value

    throw error
  }

const exposed = (error: GraphQLError, message: string, code: string): GraphQLError =>
  new GraphQLError(message, { nodes: error.nodes, source: error.source, positions: error.positions, path: error.path, extensions: { code } })

const pathOf = (error: unknown): string | undefined => (error instanceof GraphQLError && error.path ? error.path.join('.') : undefined)

/** Records an unexpected error on the span of the code that is handling it, if any, and marks the span as failed. */
export const recordOnActiveSpan = (error: unknown): void => {
  const span = trace.getActiveSpan()

  if (!span) return

  span.recordException(error instanceof Error ? error : String(error))
  span.setStatus({ code: SpanStatusCode.ERROR, message: error instanceof Error ? error.message : String(error) })
}

/**
 * Decides what clients see of an error. Errors thrown as GraphQLError (see userInputError) are shown as they are, and
 * so are the client errors of Nest (such as the guards' 401) and of the microservices. Anything else is replaced with
 * Yoga's "Unexpected error." and the id of the request, so that internal details (gRPC, database, stack traces) do
 * not reach clients but can be found in the logs: the original error is logged here, with its stack. In development
 * (NODE_ENV=development) Yoga adds the original error to the response. It is also recorded on the span it happened in,
 * which marks its trace as failed.
 */
export const createMaskError =
  (logger: () => Logger | undefined = () => PinoLogger.root) =>
  (error: unknown, message: string, isDev?: boolean): Error => {
    const original = error instanceof GraphQLError ? error.originalError : error

    if (original instanceof HttpException && original.getStatus() < 500) {
      return exposed(error as GraphQLError, original.message, HTTP_CODES[original.getStatus()] ?? ERROR_CODES.BAD_REQUEST)
    }

    const grpc = original as { code?: number; details?: string } | undefined

    if (grpc?.code !== undefined && GRPC_CODES[grpc.code] && grpc.details) {
      return exposed(error as GraphQLError, grpc.details, GRPC_CODES[grpc.code])
    }

    const masked = maskUnexpectedError(error, message, isDev) as GraphQLError

    // A GraphQLError of the application's own (or of GraphQL itself, such as a validation error) is not masked
    if (masked === error) return masked

    const requestId = currentRequestId()

    logger()?.error({ err: original, graphqlPath: pathOf(error) }, 'GraphQL operation failed')
    recordOnActiveSpan(original)

    if (requestId) Object.assign(masked.extensions, { requestId })

    return masked
  }

export const maskError = createMaskError()
