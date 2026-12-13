import { Controller, Inject } from '@nestjs/common'
import { GrpcMethod } from '@nestjs/microservices'
import { isEmpty } from 'lodash'

import { ICount, Iid, IQuery } from '../commons/commons.interface'
import { IUsersService } from './users.interface'
import { IConnection } from '../commons/cursor-pagination.interface'
import { notFound } from '../commons/rpc-errors'
import { toFindManyArgs, toSelect, toWhere } from '../commons/query-args'

import { UserDto } from './user.dto'
import { USERS_SERVICE } from './users.constants'
import { RPC_METHODS } from '../commons/grpc.constants'

@Controller()
export class UsersController {
  constructor(@Inject(USERS_SERVICE) private readonly service: IUsersService) {}

  @GrpcMethod(USERS_SERVICE, RPC_METHODS.FIND_MANY)
  async findMany(query: IQuery): Promise<IConnection<UserDto>> {
    return this.service.findMany(toFindManyArgs(query))
  }

  @GrpcMethod(USERS_SERVICE, RPC_METHODS.FIND_UNIQUE)
  async findUnique({ id }: Iid): Promise<UserDto> {
    const result = await this.service.findUnique(id)

    if (isEmpty(result)) throw notFound()

    return result
  }

  @GrpcMethod(USERS_SERVICE, RPC_METHODS.FIND_FIRST)
  async findFirst(query: IQuery): Promise<UserDto> {
    const result = await this.service.findFirst({
      select: toSelect(query.select),
      where: toWhere(query.where)
    })

    if (isEmpty(result)) throw notFound()

    return result
  }

  @GrpcMethod(USERS_SERVICE, RPC_METHODS.COUNT)
  async count(query: IQuery): Promise<ICount> {
    const count: number = await this.service.count({ where: toWhere(query.where) })

    return { count }
  }

  @GrpcMethod(USERS_SERVICE, RPC_METHODS.CREATE)
  async create(data: UserDto): Promise<UserDto> {
    return this.service.create(data)
  }

  @GrpcMethod(USERS_SERVICE, RPC_METHODS.UPDATE)
  async update({ id, data }: { id: string; data: UserDto }): Promise<UserDto> {
    return this.service.update(id, data)
  }

  @GrpcMethod(USERS_SERVICE, RPC_METHODS.DELETE_MANY)
  async deleteMany(query: IQuery): Promise<ICount> {
    const count: number = await this.service.deleteMany({ where: toWhere(query.where) })

    return { count }
  }
}
