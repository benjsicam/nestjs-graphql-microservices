import { ArgumentsHost, Catch } from '@nestjs/common'
import { BaseRpcExceptionFilter } from '@nestjs/microservices'
import { Observable } from 'rxjs'

import { toRpcError } from './rpc-errors'

/**
 * Turns query errors (bad operators, bad cursors, invalid Prisma arguments)
 * into INVALID_ARGUMENT instead of UNKNOWN.
 */
@Catch()
export class RpcExceptionFilter extends BaseRpcExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost): Observable<any> {
    return super.catch(toRpcError(exception), host)
  }
}
