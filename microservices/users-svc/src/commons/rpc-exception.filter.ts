import { ArgumentsHost, Catch } from '@nestjs/common'
import { BaseRpcExceptionFilter } from '@nestjs/microservices'
import { Observable } from 'rxjs'

import { toRpcError } from './rpc-errors'

/**
 * Answers every error with a gRPC status (see toRpcError) instead of UNKNOWN, and with a message that tells nothing
 * of the service's internals.
 */
@Catch()
export class RpcExceptionFilter extends BaseRpcExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost): Observable<any> {
    return super.catch(toRpcError(exception), host)
  }
}
