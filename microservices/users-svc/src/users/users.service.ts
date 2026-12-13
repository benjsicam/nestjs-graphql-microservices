import { PinoLogger } from 'nestjs-pino'
import { Injectable } from '@nestjs/common'

import { Prisma } from '../generated/prisma/client'
import { PrismaService } from '../prisma/prisma.service'
import { IUsersService } from './users.interface'
import { IConnection } from '../commons/cursor-pagination.interface'
import { IFindFirstArgs, IFindManyArgs, IWhereArgs } from '../commons/query-args.interface'
import { paginate } from '../commons/cursor-pagination'
import { requireWhere } from '../commons/query-args'
import { notFound } from '../commons/rpc-errors'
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

  async findMany(args: IFindManyArgs<Prisma.UserWhereInput> = {}): Promise<IConnection<UserDto>> {
    this.logger.info('UsersService#findMany.call %o', args)

    const { edges, pageInfo } = await paginate(this.prisma.user, args)

    const result: IConnection<UserDto> = {
      pageInfo,
      edges: edges.map(({ node, cursor }) => ({ node: serialize(node), cursor }))
    }

    this.logger.info('UsersService#findMany.result %o', result)

    return result
  }

  async findUnique(id: string): Promise<UserDto | null> {
    this.logger.info('UsersService#findUnique.call %o', id)

    const result = serialize(await this.prisma.user.findUnique({ where: { id } }))

    this.logger.info('UsersService#findUnique.result %o', result)

    return result
  }

  async findFirst({ where, select }: IFindFirstArgs<Prisma.UserWhereInput> = {}): Promise<UserDto | null> {
    this.logger.info('UsersService#findFirst.call %o', { where, select })

    const result = serialize(await this.prisma.user.findFirst({ where, select }))

    this.logger.info('UsersService#findFirst.result %o', result)

    return result
  }

  async count({ where }: IWhereArgs<Prisma.UserWhereInput> = {}): Promise<number> {
    this.logger.info('UsersService#count.call %o', where)

    const result: number = await this.prisma.user.count({ where })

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

  async deleteMany({ where }: IWhereArgs<Prisma.UserWhereInput>): Promise<number> {
    this.logger.info('UsersService#deleteMany.call %o', where)

    const { count } = await this.prisma.user.deleteMany({ where: requireWhere(where) })

    this.logger.info('UsersService#deleteMany.result %o', count)

    return count
  }
}
