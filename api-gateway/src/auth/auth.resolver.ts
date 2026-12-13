import { Inject, OnModuleInit, UseGuards } from '@nestjs/common'
import { lastValueFrom } from 'rxjs'
import { ClientGrpcProxy } from '@nestjs/microservices'
import { ConfigService } from '@nestjs/config'
import { Resolver, Args, Mutation, Context } from '@nestjs/graphql'
import { FastifyReply } from 'fastify'

import { isEmpty } from 'lodash'
import { PinoLogger } from 'nestjs-pino'

import { AuthService } from './auth.service'
import { RefreshAuthGuard } from './refresh-auth.guard'
import { CurrentUser } from './user.decorator'

import { IUsersService } from '../users/users.interface'
import { User, UserPayload } from '../users/user.model'
import { SignupUserInput, LoginUserInput } from '../users/user.inputs'

import { userInputError } from '../graphql/errors'
import { PasswordUtils } from '../utils/password.utils'

@Resolver()
export class AuthResolver implements OnModuleInit {
  constructor(
    @Inject('UsersServiceClient')
    private readonly usersServiceClient: ClientGrpcProxy,

    private readonly authService: AuthService,

    private readonly passwordUtils: PasswordUtils,

    private readonly configService: ConfigService,

    private readonly logger: PinoLogger
  ) {
    logger.setContext(AuthResolver.name)
  }

  private usersService: IUsersService

  onModuleInit(): void {
    this.usersService = this.usersServiceClient.getService<IUsersService>('UsersService')
  }

  @Mutation(() => UserPayload)
  async signup(@Args('data') data: SignupUserInput): Promise<UserPayload> {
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

    // An unknown email gets the same answer, after the same work, as a wrong password, so that neither the message
    // nor the response time tells whether an account exists
    const user: any = await lastValueFrom(
      this.usersService.findFirst({
        where: JSON.stringify({ email: data.email })
      })
    ).catch(() => undefined)

    const isSame: boolean = await this.passwordUtils.compare(data.password, isEmpty(user) ? await this.passwordUtils.dummyHash() : user.password)

    if (isEmpty(user) || !isSame) throw userInputError('Unable to login')

    this.setCookie(res, 'access-token', await this.authService.generateAccessToken(user), 1.8e6)
    this.setCookie(res, 'refresh-token', await this.authService.generateRefreshToken(user), 1.728e8)

    return { user }
  }

  @Mutation(() => UserPayload)
  @UseGuards(RefreshAuthGuard)
  async refreshToken(@Context() context: any, @CurrentUser() user: User): Promise<UserPayload> {
    const { res } = context

    this.setCookie(res, 'access-token', await this.authService.generateAccessToken(user), 1.8e6)
    this.setCookie(res, 'refresh-token', await this.authService.generateRefreshToken(user), 1.728e8)

    return { user }
  }

  @Mutation(() => Boolean)
  async logout(@Context() context: any): Promise<boolean> {
    const { res } = context

    this.setCookie(res, 'access-token', '', 0)
    this.setCookie(res, 'refresh-token', '', 0)

    return true
  }

  /**
   * Sets an auth cookie: HTTP only, so that scripts cannot read it; SameSite=Strict, so that browsers never send it
   * with a request from another site; and Secure in production, so that it only travels over HTTPS.
   * maxAge is in milliseconds.
   */
  private setCookie(res: FastifyReply, name: string, value: string, maxAge: number): void {
    res.setCookie(name, value, {
      httpOnly: true,
      path: '/',
      sameSite: 'strict',
      secure: this.configService.get<string>('NODE_ENV') === 'production',
      maxAge: Math.floor(maxAge / 1000),
      expires: new Date(Date.now() + maxAge)
    })
  }
}
