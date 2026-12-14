import { Inject, OnModuleInit, UseGuards } from '@nestjs/common'
import { lastValueFrom } from 'rxjs'
import { ClientGrpcProxy } from '@nestjs/microservices'
import { Resolver, Args, Mutation, Context } from '@nestjs/graphql'

import { IUsersService } from './users.interface'
import { User, UserPayload, DeleteAccountPayload } from './user.model'
import { UpdateProfileInput, UpdateEmailInput, UpdatePasswordInput } from './user.inputs'

import { ifAlreadyExists, userInputError, ERROR_MESSAGES } from '../graphql/errors'
import { PasswordUtils } from '../utils/password.utils'
import { AuthCookies } from '../auth/auth-cookies'
import { AuthService } from '../auth/auth.service'
import { PasswordResets } from '../auth/password-resets'
import { GqlAuthGuard } from '../auth/gql-auth.guard'
import { RateLimiter } from '../auth/rate-limiter'
import { CurrentUser } from '../auth/user.decorator'
import { Mailer } from '../mailer/mailer'
import { USERS_SERVICE_CLIENT, USERS_SERVICE } from './users.constants'

@Resolver()
export class UsersMutationResolver implements OnModuleInit {
  constructor(
    @Inject(USERS_SERVICE_CLIENT)
    private readonly usersServiceClient: ClientGrpcProxy,

    private readonly passwordUtils: PasswordUtils,

    private readonly authService: AuthService,

    private readonly authCookies: AuthCookies,

    private readonly rateLimiter: RateLimiter,

    private readonly passwordResets: PasswordResets,

    private readonly mailer: Mailer
  ) {}

  private usersService: IUsersService

  onModuleInit(): void {
    this.usersService = this.usersServiceClient.getService<IUsersService>(USERS_SERVICE)
  }

  @Mutation(() => UserPayload)
  @UseGuards(GqlAuthGuard)
  async updateProfile(@CurrentUser() user: User, @Args('data') data: UpdateProfileInput): Promise<UserPayload> {
    // The fields whose value differs from the account's, before the update (an unset age is null or undefined alike)
    const changes = Object.entries(data)
      .filter(([field, value]) => value !== undefined && (value ?? null) !== (user[field as keyof User] ?? null))
      .map(([field]) => field)

    const updatedUser: User = await lastValueFrom(
      this.usersService.update({
        id: user.id,
        data: {
          ...data
        }
      })
    )

    if (changes.length > 0) void this.mailer.send('profile-updated', updatedUser.email, { name: updatedUser.name, changes })

    return { user: updatedUser }
  }

  @Mutation(() => UserPayload)
  @UseGuards(GqlAuthGuard)
  async updateEmail(@Context() context: any, @CurrentUser() user: User, @Args('data', { nullable: true }) data: UpdateEmailInput): Promise<UserPayload> {
    await this.rateLimiter.consume(['passwordCheckPerAccount', user.id])

    // The password first, so that only the account's owner learns whether an email is taken
    const isSame: boolean = await this.isCurrentPassword(user, data.currentPassword)

    if (!isSame) throw userInputError(ERROR_MESSAGES.UPDATE_EMAIL_FAILED)

    const { count } = await lastValueFrom(
      this.usersService.count({
        where: JSON.stringify({ email: data.email })
      })
    )

    if (count >= 1) throw userInputError(ERROR_MESSAGES.EMAIL_TAKEN)

    const previousEmail = user.email
    const updatedUser: User = await lastValueFrom(
      this.usersService.update({
        id: user.id,
        data: {
          ...data
        }
      })
    ).catch(ifAlreadyExists(userInputError(ERROR_MESSAGES.EMAIL_TAKEN)))

    await this.rateLimiter.reset('passwordCheckPerAccount', user.id)

    await this.revokeOtherSessions(context, updatedUser)

    // Both addresses: the previous one so that its owner learns of a change they did not make
    void this.mailer.send('email-changed', updatedUser.email, { name: updatedUser.name })
    void this.mailer.send('email-changed-previous', previousEmail, { name: updatedUser.name })

    return { user: updatedUser }
  }

  @Mutation(() => UserPayload)
  @UseGuards(GqlAuthGuard)
  async updatePassword(@Context() context: any, @CurrentUser() user: User, @Args('data', { nullable: true }) data: UpdatePasswordInput): Promise<UserPayload> {
    await this.rateLimiter.consume(['passwordCheckPerAccount', user.id])

    const isSame: boolean = await this.isCurrentPassword(user, data.currentPassword)
    const isConfirmed: boolean = data.newPassword === data.confirmPassword

    if (!isSame || !isConfirmed) {
      throw userInputError(ERROR_MESSAGES.UPDATE_PASSWORD_FAILED)
    }

    const password: string = await this.passwordUtils.hash(data.newPassword)

    const updatedUser: User = await lastValueFrom(
      this.usersService.update({
        id: user.id,
        data: {
          password
        }
      })
    )

    await this.rateLimiter.reset('passwordCheckPerAccount', user.id)

    await this.revokeOtherSessions(context, updatedUser)

    void this.mailer.send('password-changed', updatedUser.email, { name: updatedUser.name })

    return { user: updatedUser }
  }

  @Mutation(() => DeleteAccountPayload)
  @UseGuards(GqlAuthGuard)
  async deleteAccount(@CurrentUser() user: User): Promise<DeleteAccountPayload> {
    return lastValueFrom(
      this.usersService.deleteMany({
        where: JSON.stringify({
          id: user.id
        })
      })
    )
  }

  /**
   * Whether this is the account's password. The signed-in user comes from the users service's cache, which never holds
   * the password hash: it is read from the database, only here.
   */
  private async isCurrentPassword(user: User, password: string): Promise<boolean> {
    const { password: hash } = await lastValueFrom(
      this.usersService.findFirst({
        where: JSON.stringify({ id: user.id }),
        select: ['password']
      })
    )

    return this.passwordUtils.compare(password, hash)
  }

  /**
   * After a change of credentials (email or password): every session, on every device, every access token and any
   * password reset link, ends; the one that made the change continues with new tokens.
   */
  private async revokeOtherSessions(context: any, user: User): Promise<void> {
    const { accessToken, refreshToken } = await this.authService.revokeAllSessions(user)

    // A reset link mailed before (possibly to the previous address) no longer works either
    await this.passwordResets.revoke(user.id)

    this.authCookies.set(context.res, accessToken, refreshToken)
  }
}
