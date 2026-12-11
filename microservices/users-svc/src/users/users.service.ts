import { PinoLogger } from 'nestjs-pino'
import { Injectable } from '@nestjs/common'

import { Prisma } from '../generated/prisma/client'
import { PrismaService } from '../prisma/prisma.service'
import { IUsersService } from './users.interface'
import { IFindAndPaginateOptions, IFindAndPaginateResult, IFindOptions } from '../commons/find-and-paginate.interface'
import { paginate } from '../commons/cursor-pagination'
import { toPrismaOrderBy, toPrismaSelect, toPrismaWhere } from '../commons/prisma-query'
import { notFound, requireWhere } from '../commons/rpc-errors'
import { serialize } from '../commons/serialize'

import { UserDto } from './user.dto'

const WRITABLE_FIELDS = ['name', 'email', 'password', 'age'] as const

const pickWritable = (data: UserDto): Record<string, any> => Object.fromEntries(WRITABLE_FIELDS.filter((field) => data[field] !== undefined).map((field) => [field, data[field]]))

@Injectable()
export class UsersService implements IUsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly logger: PinoLogger
  ) {
    logger.setContext(UsersService.name)
  }

  async find(query: IFindAndPaginateOptions = {}): Promise<IFindAndPaginateResult<UserDto>> {
    this.logger.info('UsersService#findAll.call %o', query)

    const { edges, pageInfo } = await paginate(this.prisma.user, {
      where: toPrismaWhere(query.where),
      select: toPrismaSelect(query.attributes),
      orderBy: toPrismaOrderBy(query.order),
      limit: query.limit,
      before: query.before,
      after: query.after
    })

    const result: IFindAndPaginateResult<UserDto> = {
      pageInfo,
      edges: edges.map(({ node, cursor }) => ({ node: serialize(node), cursor }))
    }

    this.logger.info('UsersService#findAll.result %o', result)

    return result
  }

  async findById(id: string): Promise<UserDto | null> {
    this.logger.info('UsersService#findById.call %o', id)

    const result = serialize(await this.prisma.user.findUnique({ where: { id } }))

    this.logger.info('UsersService#findById.result %o', result)

    return result
  }

  async findOne(query: IFindOptions = {}): Promise<UserDto | null> {
    this.logger.info('UsersService#findOne.call %o', query)

    const result = serialize(
      await this.prisma.user.findFirst({
        where: toPrismaWhere(query.where),
        select: toPrismaSelect(query.attributes)
      })
    )

    this.logger.info('UsersService#findOne.result %o', result)

    return result
  }

  async count(query: IFindOptions = {}): Promise<number> {
    this.logger.info('UsersService#count.call %o', query)

    const result: number = await this.prisma.user.count({ where: toPrismaWhere(query.where) })

    this.logger.info('UsersService#count.result %o', result)

    return result
  }

  async create(user: UserDto): Promise<UserDto> {
    this.logger.info('UsersService#create.call %o', user)

    const result = serialize(await this.prisma.user.create({ data: pickWritable(user) as Prisma.UserCreateInput }))

    this.logger.info('UsersService#create.result %o', result)

    return result
  }

  async update(id: string, user: UserDto): Promise<UserDto> {
    this.logger.info('UsersService#update.call %o', user)

    const record = await this.prisma.user.findUnique({ where: { id }, select: { id: true } })

    if (!record) throw notFound()

    const result = serialize(
      await this.prisma.user.update({
        where: { id },
        data: { ...pickWritable(user), version: { increment: 1 } }
      })
    )

    this.logger.info('UsersService#update.result %o', result)

    return result
  }

  async destroy(query: IFindOptions = {}): Promise<number> {
    this.logger.info('UsersService#destroy.call %o', query)

    const { count } = await this.prisma.user.deleteMany({ where: toPrismaWhere(requireWhere(query.where)) })

    this.logger.info('UsersService#destroy.result %o', count)

    return count
  }
}
