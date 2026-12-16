import { Inject, OnModuleInit, UnauthorizedException, UseGuards } from '@nestjs/common'
import { lastValueFrom } from 'rxjs'
import { ClientGrpcProxy } from '@nestjs/microservices'
import { Resolver, Args, Mutation, Context } from '@nestjs/graphql'
import { FastifyRequest } from 'fastify'

import { isEmpty } from 'lodash'
import { PinoLogger } from 'nestjs-pino'

import { AuthCookies } from './auth-cookies'
import { AuthService, RefreshSession } from './auth.service'
import { PASSWORD_RESET_TTL_MINUTES, PasswordResets } from './password-resets'
import { RateLimitName, RateLimiter, accountKey } from './rate-limiter'
import { RefreshAuthGuard } from './refresh-auth.guard'
import { CurrentUser } from './user.decorator'

import { IUsersService } from '../users/users.interface'
import { User, UserPayload } from '../users/user.model'
import { SignupUserInput, LoginUserInput, ForgotPasswordInput, ResetPasswordInput } from '../users/user.inputs'

import { ifAlreadyExists, ifNotFound, userInputError, ERROR_MESSAGES } from '../graphql/errors'
import { checkAge, checkLength, LIMITS } from '../graphql/input-limits'
import { Mailer } from '../mailer/mailer'
import { PasswordUtils } from '../utils/password.utils'
import { USERS_SERVICE_CLIENT, USERS_SERVICE } from '../users/users.constants'
import { REFRESH_TOKEN_COOKIE } from './auth.constants'

@Resolver()
export class AuthResolver implements OnModuleInit {
  constructor(
    @Inject(USERS_SERVICE_CLIENT)
    private readonly usersServiceClient: ClientGrpcProxy,

    private readonly authService: AuthService,

    private readonly rateLimiter: RateLimiter,

    private readonly passwordUtils: PasswordUtils,

    private readonly authCookies: AuthCookies,

    private readonly passwordResets: PasswordResets,

    private readonly mailer: Mailer,

    private readonly logger: PinoLogger
  ) {
    logger.setContext(AuthResolver.name)
  }

  private usersService: IUsersService

  onModuleInit(): void {
    this.usersService = this.usersServiceClient.getService<IUsersService>(USERS_SERVICE)
  }

  @Mutation(() => UserPayload)
  async signup(@Context() context: any, @Args('data') data: SignupUserInput): Promise<UserPayload> {
    checkLength('name', data.name, LIMITS.NAME_MAX_LENGTH, 1)
    checkLength('email', data.email, LIMITS.EMAIL_MAX_LENGTH)
    checkAge(data.age)

    await this.rateLimiter.consume(['signupPerIp', this.clientIp(context)])

    const { count } = await lastValueFrom(
      this.usersService.count({
        where: JSON.stringify({ email: data.email })
      })
    )

    if (count >= 1) throw userInputError(ERROR_MESSAGES.EMAIL_TAKEN)

    // The users service's unique index on email refuses a signup that raced another for the same email
    const user: User = await lastValueFrom(
      this.usersService.create({
        ...data,
        password: await this.passwordUtils.hash(data.password)
      })
    ).catch(ifAlreadyExists(userInputError(ERROR_MESSAGES.EMAIL_TAKEN)))

    void this.mailer.send('welcome', user.email, { name: user.name })

    // The account's creator is the viewer of the payload, which then shows them their own email
    context.req.user = user

    return { user }
  }

  @Mutation(() => UserPayload)
  async login(@Context() context: any, @Args('data') data: LoginUserInput): Promise<UserPayload> {
    const { res } = context
    const account = accountKey(data.email)
    const ip = this.clientIp(context)
    const failures: [RateLimitName, string][] = [
      ['loginFailuresPerAccountAndIp', `${account}:${ip}`],
      ['loginFailuresPerAccount', account]
    ]

    // Checked before the account is looked up, and the same for every email, known or not. Each attempt reserves a
    // failure against the account at once, so that parallel attempts cannot all pass a limit that none has reached
    // yet; a login that works gives its reservation back (with the counts cleared), so that only failures count
    await this.rateLimiter.consume(['loginPerIp', ip])
    await this.rateLimiter.reserve(...failures)

    // An unknown email gets the same answer, after the same work, as a wrong password, so that neither the message
    // nor the response time tells whether an account exists
    let user: any
    let isSame: boolean
    let version: number | undefined

    try {
      user = await lastValueFrom(
        this.usersService.findFirst({
          where: JSON.stringify({ email: data.email })
        })
      ).catch(ifNotFound(undefined))

      // Read before the password is checked: a reset that changes the password after the lookup revokes this version
      version = isEmpty(user) ? undefined : await this.authService.tokenVersion(user.id)
      isSame = await this.passwordUtils.compare(data.password, isEmpty(user) ? await this.passwordUtils.dummyHash() : user.password)
    } catch (error) {
      // Not a failed login, but a failed check: it does not count against the account
      await this.rateLimiter.release(...failures).catch((releaseError: unknown) => this.logger.error({ err: releaseError }, 'Failed to release a login reservation'))
      throw error
    }

    if (isEmpty(user) || !isSame) {
      // The account key (a hash of the email) ties failures together without keeping the email in the logs
      this.logger.warn({ account }, 'Login failed')
      throw userInputError(ERROR_MESSAGES.LOGIN_FAILED)
    }

    await Promise.all(failures.map(([name, key]) => this.rateLimiter.reset(name, key)))

    const { accessToken, refreshToken } = await this.authService.startSession(user, version)

    this.authCookies.set(res, accessToken, refreshToken)

    // Signed in from here on: the payload shows the user their own email
    context.req.user = user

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

    await this.authService.endSession(req.cookies[REFRESH_TOKEN_COOKIE])

    this.authCookies.clear(res)

    return true
  }

  /**
   * Mails a password reset link to the account of the email, if there is one. The answer is always true, and comes
   * before the account is even looked up, so that neither it nor its timing tells whether the email has an account.
   */
  @Mutation(() => Boolean)
  async forgotPassword(@Context() context: any, @Args('data') data: ForgotPasswordInput): Promise<boolean> {
    await this.rateLimiter.consume(['forgotPasswordPerIp', this.clientIp(context)], ['forgotPasswordPerAccount', accountKey(data.email)])

    void this.mailPasswordReset(data.email)

    return true
  }

  /**
   * Sets a new password with the token of a reset link, which then stops working. Every session of the account ends,
   * as after updatePassword, and the caller logs in with the new password.
   */
  @Mutation(() => Boolean)
  async resetPassword(@Context() context: any, @Args('data') data: ResetPasswordInput): Promise<boolean> {
    await this.rateLimiter.consume(['resetPasswordPerIp', this.clientIp(context)])

    // Before the token is used up, so that a typo does not cost the user their link
    if (data.newPassword !== data.confirmPassword) throw userInputError(ERROR_MESSAGES.RESET_PASSWORD_FAILED)

    // Also before the token is used up, and before anyone is signed out: a password that is too short changes nothing
    const passwordHash = await this.passwordUtils.hash(data.newPassword)

    const invalidLink = userInputError(ERROR_MESSAGES.INVALID_RESET_LINK)
    const claim = await this.passwordResets.consume(data.token)

    if (!claim) throw invalidLink

    const { userId } = claim
    let user: User | undefined

    try {
      // Every session and access token ends before the password changes: if Redis fails, the password stays as it
      // was, rather than changing while stolen sessions carry on
      await this.authService.revokeSessions(userId)

      user = await lastValueFrom(this.usersService.update({ id: userId, data: { password: passwordHash } })).catch(ifNotFound(undefined))
    } catch (error) {
      // The password did not change: the link works again, until its deadline, so that the user can retry
      await claim.restore().catch((restoreError: unknown) => this.logger.error({ err: restoreError }, 'Failed to restore a password reset link'))
      throw error
    }

    await claim.discard().catch((discardError: unknown) => this.logger.error({ err: discardError }, 'Failed to discard a used password reset link'))

    // The account was deleted since the link was sent
    if (!user) throw invalidLink

    // And again once it has: a login that checked the old password while it was changing gets no lasting session
    await this.authService.revokeSessions(userId)

    // Whoever locked the account out with wrong passwords no longer stops its owner from logging in
    const account = accountKey(user.email)

    await Promise.all([this.rateLimiter.reset('loginFailuresPerAccount', account), this.rateLimiter.reset('loginFailuresPerAccountAndIp', `${account}:${this.clientIp(context)}`)])

    void this.mailer.send('password-changed', user.email, { name: user.name })

    return true
  }

  // After forgotPassword has answered: failures are logged, never shown
  private async mailPasswordReset(email: string): Promise<void> {
    try {
      const user: User | undefined = await lastValueFrom(
        this.usersService.findFirst({
          where: JSON.stringify({ email })
        })
      ).catch(ifNotFound(undefined))

      if (!user) return

      const resetUrl = await this.passwordResets.create(user.id)

      await this.mailer.send('password-reset', user.email, { name: user.name, resetUrl, expiresInMinutes: PASSWORD_RESET_TTL_MINUTES })
    } catch (error) {
      this.logger.error({ err: error }, 'Password reset not sent')
    }
  }

  // The client's address, which is the proxy's unless TRUST_PROXY says which forwarded address to take (see app.setup.ts)
  private clientIp({ req }: { req: FastifyRequest }): string {
    return req.ip
  }
}
