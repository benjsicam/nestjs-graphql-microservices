import { Inject, OnModuleInit, UnauthorizedException, UseGuards } from '@nestjs/common'
import { lastValueFrom } from 'rxjs'
import { ClientGrpcProxy } from '@nestjs/microservices'
import { Resolver, Args, Mutation, Context } from '@nestjs/graphql'
import { FastifyRequest } from 'fastify'

import { isEmpty } from 'lodash'
import { PinoLogger } from 'nestjs-pino'

import { AuthCookies } from './auth-cookies'
import { AuthService, RefreshSession } from './auth.service'
import { RateLimiter, accountKey } from './rate-limiter'
import { RefreshAuthGuard } from './refresh-auth.guard'
import { CurrentUser } from './user.decorator'

import { IUsersService } from '../users/users.interface'
import { User, UserPayload } from '../users/user.model'
import { SignupUserInput, LoginUserInput } from '../users/user.inputs'

import { ifNotFound, userInputError } from '../graphql/errors'
import { PasswordUtils } from '../utils/password.utils'

@Resolver()
export class AuthResolver implements OnModuleInit {
  constructor(
    @Inject('UsersServiceClient')
    private readonly usersServiceClient: ClientGrpcProxy,

    private readonly authService: AuthService,

    private readonly rateLimiter: RateLimiter,

    private readonly passwordUtils: PasswordUtils,

    private readonly authCookies: AuthCookies,

    private readonly logger: PinoLogger
  ) {
    logger.setContext(AuthResolver.name)
  }

  private usersService: IUsersService

  onModuleInit(): void {
    this.usersService = this.usersServiceClient.getService<IUsersService>('UsersService')
  }

  @Mutation(() => UserPayload)
  async signup(@Context() context: any, @Args('data') data: SignupUserInput): Promise<UserPayload> {
    await this.rateLimiter.consume(['signupPerIp', this.clientIp(context)])

    const { count } = await lastValueFrom(
      this.usersService.count({
        where: JSON.stringify({ email: data.email })
      })
    )

    if (count >= 1) throw userInputError('Email taken')

    const user: User = await lastValueFrom(
      this.usersService.create({
        ...data,
        password: await this.passwordUtils.hash(data.password)
      })
    )

    return { user }
  }

  @Mutation(() => UserPayload)
  async login(@Context() context: any, @Args('data') data: LoginUserInput): Promise<UserPayload> {
    const { res } = context
    const account = accountKey(data.email)

    // Counted before the account is looked up, and the same for every email, known or not
    await this.rateLimiter.consume(['loginPerIp', this.clientIp(context)], ['loginPerAccount', account])

    // An unknown email gets the same answer, after the same work, as a wrong password, so that neither the message
    // nor the response time tells whether an account exists
    const user: any = await lastValueFrom(
      this.usersService.findFirst({
        where: JSON.stringify({ email: data.email })
      })
    ).catch(ifNotFound(undefined))

    const isSame: boolean = await this.passwordUtils.compare(data.password, isEmpty(user) ? await this.passwordUtils.dummyHash() : user.password)

    if (isEmpty(user) || !isSame) {
      // The account key (a hash of the email) ties failures together without keeping the email in the logs
      this.logger.warn({ account }, 'Login failed')
      throw userInputError('Unable to login')
    }

    await this.rateLimiter.reset('loginPerAccount', account)

    const { accessToken, refreshToken } = await this.authService.startSession(user)

    this.authCookies.set(res, accessToken, refreshToken)

    return { user }
  }

  @Mutation(() => UserPayload)
  @UseGuards(RefreshAuthGuard)
  async refreshToken(@Context() context: any, @CurrentUser() session: RefreshSession): Promise<UserPayload> {
    const { res } = context

    await this.rateLimiter.consume(['refreshPerIp', this.clientIp(context)])

    const tokens = await this.authService.rotateSession(session)

    // A refresh token works once. A second use means two holders, one of them possibly a thief: the session was
    // revoked, and both must log in again.
    if (!tokens) {
      this.logger.warn({ userId: session.user.id }, 'Refresh token reused: session revoked')
      this.authCookies.clear(res)
      throw new UnauthorizedException()
    }

    this.authCookies.set(res, tokens.accessToken, tokens.refreshToken)

    return { user: session.user }
  }

  /** Revokes the session of the refresh token, so that a copy of it cannot be used, and clears the cookies. */
  @Mutation(() => Boolean)
  async logout(@Context() context: any): Promise<boolean> {
    const { req, res } = context

    await this.authService.endSession(req.cookies['refresh-token'])

    this.authCookies.clear(res)

    return true
  }

  // The client's address, which is the proxy's unless TRUST_PROXY says which forwarded address to take (see app.setup.ts)
  private clientIp({ req }: { req: FastifyRequest }): string {
    return req.ip
  }
}
