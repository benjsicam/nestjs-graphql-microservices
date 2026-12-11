import { status } from '@grpc/grpc-js'
import { RpcException } from '@nestjs/microservices'

import { InvalidCursorError } from './cursor-pagination'
import { QueryTranslationError } from './prisma-query'
import { notFound, requireWhere, toRpcError } from './rpc-errors'

describe('rpc-errors', () => {
  it('builds a NOT_FOUND exception', () => {
    expect(notFound().getError()).toEqual({ code: status.NOT_FOUND, message: 'Record not found.' })
  })

  it.each([new QueryTranslationError('bad'), new InvalidCursorError()])('maps %p to INVALID_ARGUMENT', (error) => {
    const mapped = toRpcError(error) as RpcException

    expect(mapped).toBeInstanceOf(RpcException)
    expect(mapped.getError()).toEqual({ code: status.INVALID_ARGUMENT, message: error.message })
  })

  it('maps Prisma validation errors to INVALID_ARGUMENT', () => {
    const error = new Error('Unknown argument `nope`')
    error.name = 'PrismaClientValidationError'

    expect((toRpcError(error) as RpcException).getError()).toEqual({ code: status.INVALID_ARGUMENT, message: 'Invalid query.' })
  })

  it('leaves other errors untouched', () => {
    const error = new Error('boom')

    expect(toRpcError(error)).toBe(error)
    expect(toRpcError('text')).toBe('text')
  })

  describe('requireWhere', () => {
    it('returns a non-empty where', () => {
      expect(requireWhere({ id: 1 })).toEqual({ id: 1 })
    })

    it.each([undefined, {}])('rejects %p', (where) => {
      expect(() => requireWhere(where)).toThrow('A where clause is required.')
    })
  })
})
