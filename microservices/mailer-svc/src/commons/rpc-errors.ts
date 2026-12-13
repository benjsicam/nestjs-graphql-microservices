import { status } from '@grpc/grpc-js'
import { RpcException } from '@nestjs/microservices'
import { ERROR_MESSAGES } from './error-messages'

/** The statuses of errors the caller made (rather than the service), which are logged as warnings, without a stack. */
export const CLIENT_ERRORS: ReadonlySet<status> = new Set([status.CANCELLED, status.INVALID_ARGUMENT, status.NOT_FOUND, status.ALREADY_EXISTS, status.PERMISSION_DENIED, status.FAILED_PRECONDITION, status.ABORTED, status.OUT_OF_RANGE, status.UNAUTHENTICATED])

export const invalidArgument = (message: string): RpcException => new RpcException({ code: status.INVALID_ARGUMENT, message })

/** The gRPC status code of an RpcException. */
export const codeOf = (exception: RpcException): status => (exception.getError() as { code: status }).code

/**
 * Turns any error into the RpcException the caller gets: RpcExceptions as they are, and anything else (such as the
 * mail server refusing a message) INTERNAL, with a message that tells nothing of the service's internals (the error
 * itself is logged, see RpcLoggingInterceptor).
 */
export function toRpcError(error: unknown): RpcException {
  return error instanceof RpcException ? error : new RpcException({ code: status.INTERNAL, message: ERROR_MESSAGES.INTERNAL_ERROR })
}
