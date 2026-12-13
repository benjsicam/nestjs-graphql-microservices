import { describe, expect, it } from 'vitest'

import { status } from '@grpc/grpc-js'
import { ArgumentsHost } from '@nestjs/common'
import { lastValueFrom } from 'rxjs'

import { InvalidQueryError } from './query-args'
import { RpcExceptionFilter } from './rpc-exception.filter'

describe('RpcExceptionFilter', () => {
  const host = {} as ArgumentsHost

  it('sends query errors as INVALID_ARGUMENT', async () => {
    await expect(lastValueFrom(new RpcExceptionFilter().catch(new InvalidQueryError('bad'), host))).rejects.toEqual({ code: status.INVALID_ARGUMENT, message: 'bad' })
  })

  it('sends unexpected errors as INTERNAL, without their details', async () => {
    await expect(lastValueFrom(new RpcExceptionFilter().catch(new Error('password authentication failed for user "postgres"'), host))).rejects.toEqual({
      code: status.INTERNAL,
      message: 'Internal error.'
    })
  })
})
