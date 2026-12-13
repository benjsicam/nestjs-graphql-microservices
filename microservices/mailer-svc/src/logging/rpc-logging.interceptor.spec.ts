import { describe, expect, it, vi } from 'vitest'

import { Metadata, status } from '@grpc/grpc-js'
import { CallHandler, ExecutionContext } from '@nestjs/common'
import { RpcException } from '@nestjs/microservices'
import { PinoLogger } from 'nestjs-pino'
import { defer, lastValueFrom, of, throwError } from 'rxjs'

import { invalidArgument } from '../commons/rpc-errors'
import { currentRequestId } from './request-context'
import { RpcLoggingInterceptor } from './rpc-logging.interceptor'

class MailerController {
  send() {}
}

class HealthController {
  check() {}
}

const contextOf = (metadata?: Metadata, controller: new () => any = MailerController, handler = 'send'): ExecutionContext =>
  ({
    switchToRpc: () => ({ getContext: () => metadata }),
    getClass: () => controller,
    getHandler: () => controller.prototype[handler]
  }) as unknown as ExecutionContext

const setup = () => {
  const logger = { setContext: vi.fn(), info: vi.fn(), debug: vi.fn(), warn: vi.fn(), error: vi.fn() }

  return { logger, interceptor: new RpcLoggingInterceptor(logger as unknown as PinoLogger) }
}

const handler = (result: () => any): CallHandler => ({ handle: () => defer(result) })

describe('RpcLoggingInterceptor', () => {
  it('runs the call with the request id of its metadata, and logs it', async () => {
    const { logger, interceptor } = setup()
    const metadata = new Metadata()

    metadata.set('x-request-id', 'req-1')

    const result = await lastValueFrom(
      interceptor.intercept(
        contextOf(metadata),
        handler(() => of(currentRequestId()))
      )
    )

    expect(result).toBe('req-1')
    expect(logger.setContext).toHaveBeenCalledWith('RpcLoggingInterceptor')
    expect(logger.info).toHaveBeenCalledWith({ rpc: 'MailerController.send', code: 'OK', durationMs: expect.any(Number) }, 'RPC completed')
  })

  it('gives a call without metadata a request id of its own', async () => {
    const { interceptor } = setup()

    expect(
      await lastValueFrom(
        interceptor.intercept(
          contextOf(),
          handler(() => of(currentRequestId()))
        )
      )
    ).toMatch(/^[0-9a-f-]{36}$/)
  })

  it('logs health checks at debug level', async () => {
    const { logger, interceptor } = setup()

    await lastValueFrom(
      interceptor.intercept(
        contextOf(new Metadata(), HealthController, 'check'),
        handler(() => of({ status: 'SERVING' }))
      )
    )

    expect(logger.debug).toHaveBeenCalledWith(expect.objectContaining({ rpc: 'HealthController.check' }), 'RPC completed')
    expect(logger.info).not.toHaveBeenCalled()
  })

  it("logs the caller's mistakes as warnings", async () => {
    const { logger, interceptor } = setup()

    await expect(
      lastValueFrom(
        interceptor.intercept(
          contextOf(),
          handler(() => throwError(() => invalidArgument('Unknown template.')))
        )
      )
    ).rejects.toEqual(invalidArgument('Unknown template.'))

    expect(logger.warn).toHaveBeenCalledWith({ rpc: 'MailerController.send', code: 'INVALID_ARGUMENT', durationMs: expect.any(Number), reason: 'Unknown template.' }, 'RPC failed')
    expect(logger.error).not.toHaveBeenCalled()
  })

  it('logs anything else as an error, with the original, and answers INTERNAL', async () => {
    const { logger, interceptor } = setup()
    const error = new Error('connection terminated')

    const exception = await lastValueFrom(
      interceptor.intercept(
        contextOf(),
        handler(() => Promise.reject(error))
      )
    ).catch((rejected: unknown) => rejected)

    expect(exception).toBeInstanceOf(RpcException)
    expect((exception as RpcException).getError()).toEqual({ code: status.INTERNAL, message: 'Internal error.' })

    expect(logger.error).toHaveBeenCalledWith({ rpc: 'MailerController.send', code: 'INTERNAL', durationMs: expect.any(Number), err: error }, 'RPC failed')
  })
})
