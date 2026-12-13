import { PinoLogger } from 'nestjs-pino'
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
  constructor(
    @Inject('UsersService') private readonly service: IUsersService,
    private readonly logger: PinoLogger
  ) {
    logger.setContext(UsersController.name)
  }

  @GrpcMethod('UsersService', 'findMany')
  async findMany(query: IQuery): Promise<IConnection<UserDto>> {
    this.logger.info('UsersController#findMany.call %o', query)

    const result = await this.service.findMany({
      select: toSelect(query.select),
      where: toWhere(query.where),
      orderBy: toOrderBy(query.orderBy),
      take: query.take,
      before: query.before || undefined,
      after: query.after || undefined
    })

    this.logger.info('UsersController#findMany.result %o', result)

    return result
  }

  @GrpcMethod('UsersService', 'findUnique')
  async findUnique({ id }: Iid): Promise<UserDto> {
    this.logger.info('UsersController#findUnique.call %o', id)

    const result = await this.service.findUnique(id)

    this.logger.info('UsersController#findUnique.result %o', result)

    if (isEmpty(result)) throw notFound()

    return result
  }

  @GrpcMethod('UsersService', 'findFirst')
  async findFirst(query: IQuery): Promise<UserDto> {
    this.logger.info('UsersController#findFirst.call %o', query)

    const result = await this.service.findFirst({
      select: toSelect(query.select),
      where: toWhere(query.where)
    })

    this.logger.info('UsersController#findFirst.result %o', result)

    if (isEmpty(result)) throw notFound()

    return result
  }

  @GrpcMethod('UsersService', 'count')
  async count(query: IQuery): Promise<ICount> {
    this.logger.info('UsersController#count.call %o', query)

    const count: number = await this.service.count({ where: toWhere(query.where) })

    this.logger.info('UsersController#count.result %o', count)

    return { count }
  }

  @GrpcMethod('UsersService', 'create')
  async create(data: UserDto): Promise<UserDto> {
    this.logger.info('UsersController#create.call %o', data)

    const result = await this.service.create(data)

    this.logger.info('UsersController#create.result %o', result)

    return result
  }

  @GrpcMethod('UsersService', 'update')
  async update({ id, data }: { id: string; data: UserDto }): Promise<UserDto> {
    this.logger.info('UsersController#update.call %o %o', id, data)

    const result = await this.service.update(id, data)

    this.logger.info('UsersController#update.result %o', result)

    return result
  }

  @GrpcMethod('UsersService', 'deleteMany')
  async deleteMany(query: IQuery): Promise<ICount> {
    this.logger.info('UsersController#deleteMany.call %o', query)

    const count: number = await this.service.deleteMany({ where: toWhere(query.where) })

    this.logger.info('UsersController#deleteMany.result %o', count)

    return { count }
  }
}
