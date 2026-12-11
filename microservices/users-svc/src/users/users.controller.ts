import { PinoLogger } from 'nestjs-pino'
import { Controller, Inject } from '@nestjs/common'
import { GrpcMethod } from '@nestjs/microservices'
import { isEmpty } from 'lodash'

import { ICount, IQuery } from '../commons/commons.interface'
import { IUsersService } from './users.interface'
import { IFindPayload } from '../commons/cursor-pagination.interface'
import { notFound } from '../commons/rpc-errors'
import { parseWhere } from '../commons/query-parser'

import { UserDto } from './user.dto'

@Controller()
export class UsersController {
  constructor(
    @Inject('UsersService') private readonly service: IUsersService,
    private readonly logger: PinoLogger
  ) {
    logger.setContext(UsersController.name)
  }

  @GrpcMethod('UsersService', 'find')
  async find(query: IQuery): Promise<IFindPayload<UserDto>> {
    this.logger.info('UsersController#findAll.call %o', query)

    const result: IFindPayload<UserDto> = await this.service.find({
      attributes: !isEmpty(query.select) ? ['id'].concat(query.select) : undefined,
      where: parseWhere(query.where),
      order: !isEmpty(query.orderBy) ? [query.orderBy] : undefined,
      limit: query.limit > 0 ? query.limit : 25,
      before: !isEmpty(query.before) ? query.before : undefined,
      after: !isEmpty(query.after) ? query.after : undefined
    })

    this.logger.info('UsersController#findAll.result %o', result)

    return result
  }

  @GrpcMethod('UsersService', 'findById')
  async findById({ id }: { id: string }): Promise<UserDto> {
    this.logger.info('UsersController#findById.call %o', id)

    const result = await this.service.findById(id)

    this.logger.info('UsersController#findById.result %o', result)

    if (isEmpty(result)) throw notFound()

    return result
  }

  @GrpcMethod('UsersService', 'findOne')
  async findOne(query: IQuery): Promise<UserDto> {
    this.logger.info('UsersController#findOne.call %o', query)

    const result = await this.service.findOne({
      attributes: !isEmpty(query.select) ? query.select : undefined,
      where: parseWhere(query.where)
    })

    this.logger.info('UsersController#findOne.result %o', result)

    if (isEmpty(result)) throw notFound()

    return result
  }

  @GrpcMethod('UsersService', 'count')
  async count(query: IQuery): Promise<ICount> {
    this.logger.info('UsersController#count.call %o', query)

    const count: number = await this.service.count({ where: parseWhere(query.where) })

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

  @GrpcMethod('UsersService', 'destroy')
  async destroy(query: IQuery): Promise<ICount> {
    this.logger.info('UsersController#destroy.call %o', query)

    const count: number = await this.service.destroy({ where: parseWhere(query.where) })

    this.logger.info('UsersController#destroy.result %o', count)

    return { count }
  }
}
