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
  constructor(private readonly prisma: PrismaService) {}

  async findMany(args: IFindManyArgs<Prisma.UserWhereInput> = {}): Promise<IConnection<UserDto>> {
    const { edges, pageInfo } = await paginate(this.prisma.user, args)

    return {
      pageInfo,
      edges: edges.map(({ node, cursor }) => ({ node: serialize(node), cursor }))
    }
  }

  async findUnique(id: string): Promise<UserDto | null> {
    return serialize(await this.prisma.user.findUnique({ where: { id } }))
  }

  async findFirst({ where, select }: IFindFirstArgs<Prisma.UserWhereInput> = {}): Promise<UserDto | null> {
    return serialize(await this.prisma.user.findFirst({ where, select }))
  }

  async count({ where }: IWhereArgs<Prisma.UserWhereInput> = {}): Promise<number> {
    return this.prisma.user.count({ where })
  }

  async create(user: UserDto): Promise<UserDto> {
    return serialize(await this.prisma.user.create({ data: pickWritable(user) as Prisma.UserCreateInput }))
  }

  async update(id: string, user: UserDto): Promise<UserDto> {
    const record = await this.prisma.user.findUnique({ where: { id }, select: { id: true } })

    if (!record) throw notFound()

    return serialize(
      await this.prisma.user.update({
        where: { id },
        data: { ...pickWritable(user), version: { increment: 1 } }
      })
    )
  }

  async deleteMany({ where }: IWhereArgs<Prisma.UserWhereInput>): Promise<number> {
    const { count } = await this.prisma.user.deleteMany({ where: requireWhere(where) })

    return count
  }
}
