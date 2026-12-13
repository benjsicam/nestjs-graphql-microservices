import { status } from '@grpc/grpc-js'
import { HttpException } from '@nestjs/common'
import { GraphQLError } from 'graphql'
import { maskError as maskUnexpectedError } from 'graphql-yoga'

/**
 * The gRPC statuses the microservices answer for a client's mistake, with a message meant for the client (in the
 * error's `details`): an invalid where/orderBy or cursor, a record that does not exist, another user's record.
 */
const GRPC_CODES: Record<number, string> = {
  [status.INVALID_ARGUMENT]: 'BAD_USER_INPUT',
  [status.NOT_FOUND]: 'NOT_FOUND',
  [status.PERMISSION_DENIED]: 'FORBIDDEN'
}

const HTTP_CODES: Record<number, string> = {
  400: 'BAD_REQUEST',
  401: 'UNAUTHENTICATED',
  403: 'FORBIDDEN',
  404: 'NOT_FOUND'
}

/** An error caused by what the client sent, shown to it as is. */
export const userInputError = (message: string): GraphQLError => new GraphQLError(message, { extensions: { code: 'BAD_USER_INPUT' } })

const exposed = (error: GraphQLError, message: string, code: string): GraphQLError =>
  new GraphQLError(message, { nodes: error.nodes, source: error.source, positions: error.positions, path: error.path, extensions: { code } })

/**
 * Decides what clients see of an error. Errors thrown as GraphQLError (see userInputError) are shown as they are, and
 * so are the client errors of Nest (such as the guards' 401) and of the microservices. Anything else is replaced with
 * Yoga's "Unexpected error.", so that internal details (gRPC, database, stack traces) do not reach clients; it is
 * still logged, and in development (NODE_ENV=development) Yoga adds the original error to the response.
 */
export const maskError = (error: unknown, message: string, isDev?: boolean): Error => {
  if (!(error instanceof GraphQLError)) return maskUnexpectedError(error, message, isDev)

  const original = error.originalError

  if (original instanceof HttpException && original.getStatus() < 500) {
    return exposed(error, original.message, HTTP_CODES[original.getStatus()] ?? 'BAD_REQUEST')
  }

  const grpc = original as { code?: number; details?: string } | undefined

  if (grpc?.code !== undefined && GRPC_CODES[grpc.code] && grpc.details) {
    return exposed(error, grpc.details, GRPC_CODES[grpc.code])
  }

  return maskUnexpectedError(error, message, isDev)
}
