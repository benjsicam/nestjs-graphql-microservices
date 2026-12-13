import { describe, expect, it } from 'vitest'

import { status } from '@grpc/grpc-js'
import { RpcException } from '@nestjs/microservices'

import { CacheUnavailableError } from '../cache/entity-cache'
import { InvalidCursorError } from './cursor-pagination'
import { InvalidQueryError } from './query-args'
import { codeOf, notFound, toRpcError } from './rpc-errors'

const prismaError = (name: string, code?: string): Error => Object.assign(new Error('Invalid `prisma.user.create()` invocation: secret details'), { name, code })

describe('rpc-errors', () => {
  it('builds a NOT_FOUND exception', () => {
    expect(notFound().getError()).toEqual({ code: status.NOT_FOUND, message: 'Record not found.' })
    expect(codeOf(notFound())).toBe(status.NOT_FOUND)
  })

  it('leaves RpcExceptions as they are', () => {
    const exception = notFound()

    expect(toRpcError(exception)).toBe(exception)
  })

  it.each([new InvalidQueryError('bad'), new InvalidCursorError()])('maps %p to INVALID_ARGUMENT', (error) => {
    expect(toRpcError(error).getError()).toEqual({ code: status.INVALID_ARGUMENT, message: error.message })
  })

  it('maps Prisma validation errors to INVALID_ARGUMENT', () => {
    expect(toRpcError(prismaError('PrismaClientValidationError')).getError()).toEqual({ code: status.INVALID_ARGUMENT, message: 'Invalid query.' })
  })

  it.each([
    ['P2025', status.NOT_FOUND, 'Record not found.'],
    ['P2002', status.ALREADY_EXISTS, 'Record already exists.'],
    ['P2003', status.FAILED_PRECONDITION, 'A related record does not exist.'],
    ['P2014', status.FAILED_PRECONDITION, 'The change would break a relation.'],
    ['P2000', status.INVALID_ARGUMENT, 'Invalid data.'],
    ['P2034', status.ABORTED, 'Conflicting change. Try again.'],
    ['P1001', status.UNAVAILABLE, 'Service unavailable.'],
    ['P2024', status.UNAVAILABLE, 'Service unavailable.'],
    ['P2010', status.INTERNAL, 'Internal error.']
  ])('maps Prisma error %s to %s', (code, grpcCode, message) => {
    expect(toRpcError(prismaError('PrismaClientKnownRequestError', code)).getError()).toEqual({ code: grpcCode, message })
  })

  it('maps Prisma connection failures to UNAVAILABLE', () => {
    expect(toRpcError(prismaError('PrismaClientInitializationError')).getError()).toEqual({ code: status.UNAVAILABLE, message: 'Service unavailable.' })
  })

  it('maps a write the cache held back to UNAVAILABLE', () => {
    expect(toRpcError(new CacheUnavailableError()).getError()).toEqual({ code: status.UNAVAILABLE, message: 'Service unavailable.' })
  })

  it.each([new Error('boom'), prismaError('PrismaClientKnownRequestError'), 'text', null, undefined])('maps %p to INTERNAL, without its details', (error) => {
    const mapped = toRpcError(error)

    expect(mapped).toBeInstanceOf(RpcException)
    expect(mapped.getError()).toEqual({ code: status.INTERNAL, message: 'Internal error.' })
  })
})
