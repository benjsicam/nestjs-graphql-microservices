import { describe, expect, it } from 'vitest'

import { status } from '@grpc/grpc-js'
import { RpcException } from '@nestjs/microservices'

import { codeOf, invalidArgument, toRpcError } from './rpc-errors'

describe('rpc-errors', () => {
  it('builds an INVALID_ARGUMENT exception', () => {
    expect(invalidArgument('Unknown template.').getError()).toEqual({ code: status.INVALID_ARGUMENT, message: 'Unknown template.' })
    expect(codeOf(invalidArgument('bad'))).toBe(status.INVALID_ARGUMENT)
  })

  it('leaves RpcExceptions as they are', () => {
    const exception = invalidArgument('bad')

    expect(toRpcError(exception)).toBe(exception)
  })

  it.each([new Error('Invalid login: 535 Authentication failed'), 'text', undefined])('maps %p to INTERNAL, without its details', (error) => {
    const mapped = toRpcError(error)

    expect(mapped).toBeInstanceOf(RpcException)
    expect(mapped.getError()).toEqual({ code: status.INTERNAL, message: 'Internal error.' })
  })
})
