import { Controller, Inject } from '@nestjs/common'
import { GrpcMethod } from '@nestjs/microservices'
import { isEmpty } from 'lodash'

import { ICount, Iid, IQuery } from '../commons/commons.interface'
import { IUsersService } from './users.interface'
import { IConnection } from '../commons/cursor-pagination.interface'
import { notFound } from '../commons/rpc-errors'
import { toOrderBy, toSelect, toWhere } from '../commons/query-args'

import { UserDto } from './user.dto'

@Controller()
export class UsersController {
  constructor(@Inject('UsersService') private readonly service: IUsersService) {}

  @GrpcMethod('UsersService', 'findMany')
  async findMany(query: IQuery): Promise<IConnection<UserDto>> {
    return this.service.findMany({
      select: toSelect(query.select),
      where: toWhere(query.where),
      orderBy: toOrderBy(query.orderBy),
      take: query.take,
      before: query.before || undefined,
      after: query.after || undefined
    })
  }

  @GrpcMethod('UsersService', 'findUnique')
  async findUnique({ id }: Iid): Promise<UserDto> {
    const result = await this.service.findUnique(id)

    if (isEmpty(result)) throw notFound()

    return result
  }

  @GrpcMethod('UsersService', 'findFirst')
  async findFirst(query: IQuery): Promise<UserDto> {
    const result = await this.service.findFirst({
      select: toSelect(query.select),
      where: toWhere(query.where)
    })

    if (isEmpty(result)) throw notFound()

    return result
  }

  @GrpcMethod('UsersService', 'count')
  async count(query: IQuery): Promise<ICount> {
    const count: number = await this.service.count({ where: toWhere(query.where) })

    return { count }
  }

  @GrpcMethod('UsersService', 'create')
  async create(data: UserDto): Promise<UserDto> {
    return this.service.create(data)
  }

  @GrpcMethod('UsersService', 'update')
  async update({ id, data }: { id: string; data: UserDto }): Promise<UserDto> {
    return this.service.update(id, data)
  }

  @GrpcMethod('UsersService', 'deleteMany')
  async deleteMany(query: IQuery): Promise<ICount> {
    const count: number = await this.service.deleteMany({ where: toWhere(query.where) })

    return { count }
  }
}
