import { status } from '@grpc/grpc-js'
import { RpcException } from '@nestjs/microservices'

import { QueryTranslationError } from './prisma-query'
import { InvalidCursorError } from './cursor-pagination'

export const notFound = (): RpcException => new RpcException({ code: status.NOT_FOUND, message: 'Record not found.' })

/**
 * Maps query-shaped client errors to INVALID_ARGUMENT and leaves anything else untouched.
 */
export function toRpcError(error: unknown): unknown {
  if (error instanceof QueryTranslationError || error instanceof InvalidCursorError) {
    return new RpcException({ code: status.INVALID_ARGUMENT, message: error.message })
  }

  if (error instanceof Error && error.name === 'PrismaClientValidationError') {
    return new RpcException({ code: status.INVALID_ARGUMENT, message: 'Invalid query.' })
  }

  return error
}

/**
 * Refuses an unconditional bulk delete, as Sequelize did.
 */
export function requireWhere(where: Record<string, any> | undefined): Record<string, any> {
  if (!where || Object.keys(where).length === 0) throw new QueryTranslationError('A where clause is required.')

  return where
}
