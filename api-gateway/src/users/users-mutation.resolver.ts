import { Inject, OnModuleInit, UseGuards } from '@nestjs/common'
import { lastValueFrom } from 'rxjs'
import { ClientGrpcProxy } from '@nestjs/microservices'
import { Resolver, Args, Mutation, Context } from '@nestjs/graphql'

import { PinoLogger } from 'nestjs-pino'

import { IUsersService } from './users.interface'
import { User, UserPayload, DeleteAccountPayload } from './user.model'
import { UpdateProfileInput, UpdateEmailInput, UpdatePasswordInput } from './user.inputs'

import { userInputError } from '../graphql/errors'
import { PasswordUtils } from '../utils/password.utils'
import { AuthCookies } from '../auth/auth-cookies'
import { AuthService } from '../auth/auth.service'
import { GqlAuthGuard } from '../auth/gql-auth.guard'
import { RateLimiter } from '../auth/rate-limiter'
import { CurrentUser } from '../auth/user.decorator'

@Resolver()
export class UsersMutationResolver implements OnModuleInit {
  constructor(
    @Inject('UsersServiceClient')
    private readonly usersServiceClient: ClientGrpcProxy,

    private readonly passwordUtils: PasswordUtils,

    private readonly authService: AuthService,

    private readonly authCookies: AuthCookies,

    private readonly rateLimiter: RateLimiter,

    private readonly logger: PinoLogger
  ) {
    logger.setContext(UsersMutationResolver.name)
  }

  private usersService: IUsersService

  onModuleInit(): void {
    this.usersService = this.usersServiceClient.getService<IUsersService>('UsersService')
  }

  @Mutation(() => UserPayload)
  @UseGuards(GqlAuthGuard)
  async updateProfile(@CurrentUser() user: User, @Args('data') data: UpdateProfileInput): Promise<UserPayload> {
    const updatedUser: User = await lastValueFrom(
      this.usersService.update({
        id: user.id,
        data: {
          ...data
        }
      })
    )

    return { user: updatedUser }
  }

  @Mutation(() => UserPayload)
  @UseGuards(GqlAuthGuard)
  async updateEmail(@Context() context: any, @CurrentUser() user: User, @Args('data', { nullable: true }) data: UpdateEmailInput): Promise<UserPayload> {
    await this.rateLimiter.consume(['passwordCheckPerAccount', user.id])

    // The password first, so that only the account's owner learns whether an email is taken
    const isSame: boolean = await this.passwordUtils.compare(data.currentPassword, user.password)

    if (!isSame) throw userInputError('Error updating email. Kindly check the email or password provided')

    const { count } = await lastValueFrom(
      this.usersService.count({
        where: JSON.stringify({ email: data.email })
      })
    )

    if (count >= 1) throw userInputError('Email taken')

    const updatedUser: User = await lastValueFrom(
      this.usersService.update({
        id: user.id,
        data: {
          ...data
        }
      })
    )

    await this.rateLimiter.reset('passwordCheckPerAccount', user.id)

    await this.revokeOtherSessions(context, updatedUser)

    return { user: updatedUser }
  }

  @Mutation(() => UserPayload)
  @UseGuards(GqlAuthGuard)
  async updatePassword(@Context() context: any, @CurrentUser() user: User, @Args('data', { nullable: true }) data: UpdatePasswordInput): Promise<UserPayload> {
    await this.rateLimiter.consume(['passwordCheckPerAccount', user.id])

    const isSame: boolean = await this.passwordUtils.compare(data.currentPassword, user.password)
    const isConfirmed: boolean = data.newPassword === data.confirmPassword

    if (!isSame || !isConfirmed) {
      throw userInputError('Error updating password. Kindly check your passwords.')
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
   * After a change of credentials (email or password): every session, on every device, and every access token, ends;
   * the one that made the change continues with new tokens.
   */
  private async revokeOtherSessions(context: any, user: User): Promise<void> {
    const { accessToken, refreshToken } = await this.authService.revokeAllSessions(user)

    this.authCookies.set(context.res, accessToken, refreshToken)
  }
}
