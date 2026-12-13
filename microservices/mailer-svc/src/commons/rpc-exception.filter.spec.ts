import { describe, expect, it } from 'vitest'

import { status } from '@grpc/grpc-js'
import { ArgumentsHost } from '@nestjs/common'
import { lastValueFrom } from 'rxjs'

import { invalidArgument } from './rpc-errors'
import { RpcExceptionFilter } from './rpc-exception.filter'

describe('RpcExceptionFilter', () => {
  const host = {} as ArgumentsHost

  it('sends RpcExceptions as they are', async () => {
    await expect(lastValueFrom(new RpcExceptionFilter().catch(invalidArgument('bad'), host))).rejects.toEqual({ code: status.INVALID_ARGUMENT, message: 'bad' })
  })

  it('sends unexpected errors as INTERNAL, without their details', async () => {
    await expect(lastValueFrom(new RpcExceptionFilter().catch(new Error('connect ECONNREFUSED 10.0.0.1:587'), host))).rejects.toEqual({ code: status.INTERNAL, message: 'Internal error.' })
  })
})
