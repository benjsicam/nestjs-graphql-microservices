import { ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common'
import { get } from 'lodash'

import { GqlAuthGuard } from './gql-auth.guard'
import { ACCESS_TOKEN_COOKIE } from './auth.constants'

/**
 * For queries that anyone may run, and that show the signed-in user more (such as their own drafts): sets the user
 * when the access token is valid, and lets the request through without one when there is no token. A token that is
 * there but no longer valid fails as with GqlAuthGuard (UNAUTHENTICATED), so that the client refreshes its session
 * rather than be shown less than it should.
 */
@Injectable()
export class GqlOptionalAuthGuard extends GqlAuthGuard {
  handleRequest<TUser>(error: unknown, user: TUser | false, _info: unknown, context: ExecutionContext): TUser | undefined {
    if (user) return user

    if (error || get(this.getRequest(context), ['cookies', ACCESS_TOKEN_COOKIE])) throw error instanceof Error ? error : new UnauthorizedException()

    return undefined
  }
}
