import { Inject, OnModuleInit, UseGuards } from '@nestjs/common'
import { lastValueFrom } from 'rxjs'
import { ClientGrpcProxy } from '@nestjs/microservices'
import { Query, Resolver, Args, ID, Int } from '@nestjs/graphql'

import { PinoLogger } from 'nestjs-pino'

import { IUsersService } from './users.interface'
import { User, UsersConnection } from './user.model'
import { UserCountArgs, UsersArgs } from './user.args'

import { QueryUtils } from '../utils/query.utils'
import { GqlAuthGuard } from '../auth/gql-auth.guard'
import { CurrentUser } from '../auth/user.decorator'

@Resolver(() => User)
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

  @Query(() => UsersConnection, { name: 'users', nullable: true })
  @UseGuards(GqlAuthGuard)
  async getUsers(@Args() { q, first, last, before, after, where, orderBy }: UsersArgs): Promise<UsersConnection> {
    return lastValueFrom(this.usersService.findMany(this.queryUtils.findMany([this.queryUtils.search('name', q), where], orderBy, { first, last, before, after })))
  }

  @Query(() => User, { name: 'user' })
  @UseGuards(GqlAuthGuard)
  async getUser(@Args('id', { type: () => ID }) id: string): Promise<User> {
    return lastValueFrom(this.usersService.findUnique({ id }))
  }

  @Query(() => Int, { name: 'userCount' })
  @UseGuards(GqlAuthGuard)
  async getUserCount(@Args() { q, where }: UserCountArgs): Promise<number> {
    const { count } = await lastValueFrom(this.usersService.count({ where: this.queryUtils.where(this.queryUtils.search('name', q), where) }))

    return count
  }

  @Query(() => User, { name: 'me' })
  @UseGuards(GqlAuthGuard)
  async getProfile(@CurrentUser() user: User): Promise<User> {
    return lastValueFrom(this.usersService.findUnique({ id: user.id }))
  }
}
