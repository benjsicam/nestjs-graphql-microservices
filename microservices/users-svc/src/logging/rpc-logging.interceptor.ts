import { performance } from 'node:perf_hooks'

import { Metadata, status } from '@grpc/grpc-js'
import { CallHandler, ExecutionContext, Injectable, NestInterceptor } from '@nestjs/common'
import { PinoLogger } from 'nestjs-pino'
import { catchError, Observable, tap, throwError } from 'rxjs'

import { CLIENT_ERRORS, codeOf, toRpcError } from '../commons/rpc-errors'
import { REQUEST_ID_KEY, requestContext, requestIdFrom } from './request-context'
import { HealthController } from '../health/health.controller'

/**
 * Logs one line for each call, with the method, its gRPC status and how long it took, and runs the call with the
 * request id the caller sent in its metadata (or a new one), so that every line logged while handling it carries
 * that id. Neither the request nor the response is logged: they hold personal data.
 *
 * Errors are turned into the RpcException the caller gets (see toRpcError): the caller's mistakes are logged as
 * warnings, anything else as errors, with the original error and its stack.
 */
@Injectable()
export class RpcLoggingInterceptor implements NestInterceptor {
  constructor(private readonly logger: PinoLogger) {
    logger.setContext(RpcLoggingInterceptor.name)
  }

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const metadata = context.switchToRpc().getContext<Metadata | undefined>()
    const requestId = requestIdFrom(metadata?.get?.(REQUEST_ID_KEY)[0])
    const rpc = `${context.getClass().name}.${context.getHandler().name}`
    const start = performance.now()
    const durationMs = () => Math.round(performance.now() - start)

    // Probes call the health check every few seconds
    const completed = rpc.startsWith(`${HealthController.name}.`) ? 'debug' : 'info'

    return new Observable((subscriber) =>
      requestContext.run({ requestId }, () =>
        next
          .handle()
          .pipe(
            tap({ complete: () => this.logger[completed]({ rpc, code: 'OK', durationMs: durationMs() }, 'RPC completed') }),
            catchError((error: unknown) => {
              const exception = toRpcError(error)
              const code = codeOf(exception)
              const fields = { rpc, code: status[code], durationMs: durationMs() }

              if (CLIENT_ERRORS.has(code)) this.logger.warn({ ...fields, reason: (exception.getError() as { message: string }).message }, 'RPC failed')
              else this.logger.error({ ...fields, err: error }, 'RPC failed')

              return throwError(() => exception)
            })
          )
          .subscribe(subscriber)
      )
    )
  }
}
