import { Inject, OnModuleInit, UseGuards } from '@nestjs/common'
import { lastValueFrom } from 'rxjs'
import { ClientGrpcProxy } from '@nestjs/microservices'
import { Query, Resolver, Args } from '@nestjs/graphql'

import { PinoLogger } from 'nestjs-pino'

import { IUsersService } from './users.interface'
import { User, UsersConnection, UserOrderByInput, UserWhereInput } from '../graphql/typings'

import { QueryUtils } from '../utils/query.utils'
import { GqlAuthGuard } from '../auth/gql-auth.guard'
import { CurrentUser } from '../auth/user.decorator'

@Resolver('User')
export class UsersQueryResolver implements OnModuleInit {
  constructor(
    @Inject('UsersServiceClient')
    private readonly usersServiceClient: ClientGrpcProxy,

    private readonly queryUtils: QueryUtils,

    private readonly logger: PinoLogger
  ) {
    logger.setContext(UsersQueryResolver.name)
  }

  private usersService: IUsersService

  onModuleInit(): void {
    this.usersService = this.usersServiceClient.getService<IUsersService>('UsersService')
  }

  @Query('users')
  @UseGuards(GqlAuthGuard)
  async getUsers(
    @Args('q') q: string,
    @Args('first') first: number,
    @Args('last') last: number,
    @Args('before') before: string,
    @Args('after') after: string,
    @Args('where') where: UserWhereInput,
    @Args('orderBy') orderBy: UserOrderByInput[]
  ): Promise<UsersConnection> {
    return lastValueFrom(this.usersService.findMany(this.queryUtils.findMany([this.queryUtils.search('name', q), where], orderBy, { first, last, before, after })))
  }

  @Query('user')
  @UseGuards(GqlAuthGuard)
  async getUser(@Args('id') id: string): Promise<User> {
    return lastValueFrom(this.usersService.findUnique({ id }))
  }

  @Query('userCount')
  @UseGuards(GqlAuthGuard)
  async getUserCount(@Args('q') q: string, @Args('where') where: UserWhereInput): Promise<number> {
    const { count } = await lastValueFrom(this.usersService.count({ where: this.queryUtils.where(this.queryUtils.search('name', q), where) }))

    return count
  }

  @Query('me')
  @UseGuards(GqlAuthGuard)
  async getProfile(@CurrentUser() user: User): Promise<User> {
    return lastValueFrom(this.usersService.findUnique({ id: user.id }))
  }
}
