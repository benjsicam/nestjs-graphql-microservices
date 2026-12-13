import { Injectable, ExecutionContext } from '@nestjs/common'
import { AuthGuard } from '@nestjs/passport'
import { GqlExecutionContext } from '@nestjs/graphql'
import { JWT_REFRESH_STRATEGY } from './auth.constants'

@Injectable()
export class RefreshAuthGuard extends AuthGuard(JWT_REFRESH_STRATEGY) {
  getRequest(context: ExecutionContext): any {
    const ctx = GqlExecutionContext.create(context)
    return ctx.getContext().req
  }
}
