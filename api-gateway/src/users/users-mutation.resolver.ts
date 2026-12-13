import { Inject, OnModuleInit, UseGuards } from '@nestjs/common'
import { lastValueFrom } from 'rxjs'
import { ClientGrpcProxy } from '@nestjs/microservices'
import { Resolver, Args, Mutation } from '@nestjs/graphql'

import { PinoLogger } from 'nestjs-pino'

import { IUsersService } from './users.interface'
import { User, UserPayload, DeleteAccountPayload } from './user.model'
import { UpdateProfileInput, UpdateEmailInput, UpdatePasswordInput } from './user.inputs'

import { userInputError } from '../graphql/errors'
import { PasswordUtils } from '../utils/password.utils'
import { GqlAuthGuard } from '../auth/gql-auth.guard'
import { CurrentUser } from '../auth/user.decorator'

@Resolver()
export class UsersMutationResolver implements OnModuleInit {
  constructor(
    @Inject('UsersServiceClient')
    private readonly usersServiceClient: ClientGrpcProxy,

    private readonly passwordUtils: PasswordUtils,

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
  async updateEmail(@CurrentUser() user: User, @Args('data', { nullable: true }) data: UpdateEmailInput): Promise<UserPayload> {
    const { count } = await lastValueFrom(
      this.usersService.count({
        where: JSON.stringify({ email: data.email })
      })
    )

    if (count >= 1) throw userInputError('Email taken')

    const isSame: boolean = await this.passwordUtils.compare(data.currentPassword, user.password)

    if (!isSame) throw userInputError('Error updating email. Kindly check the email or password provided')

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
  async updatePassword(@CurrentUser() user: User, @Args('data', { nullable: true }) data: UpdatePasswordInput): Promise<UserPayload> {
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
}
