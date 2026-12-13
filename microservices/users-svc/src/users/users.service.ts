import { Injectable } from '@nestjs/common'

import { Prisma } from '../generated/prisma/client'
import { PrismaService } from '../prisma/prisma.service'
import { EntityCache } from '../cache/entity-cache'
import { idLookup, idLookupConnection } from '../cache/id-lookup'
import { IUsersService } from './users.interface'
import { IConnection } from '../commons/cursor-pagination.interface'
import { IFindFirstArgs, IFindManyArgs, IWhereArgs } from '../commons/query-args.interface'
import { paginate } from '../commons/cursor-pagination'
import { requireWhere } from '../commons/query-args'
import { notFound } from '../commons/rpc-errors'
import { serialize } from '../commons/serialize'

import { UserDto } from './user.dto'

const WRITABLE_FIELDS = ['name', 'email', 'password', 'age'] as const

const ENTITY = 'user'

/** How many records deleteMany looks up, uncaches and deletes at a time. */
export const DELETE_BATCH_SIZE = 1000

// The password hash is never cached: findUnique and findMany, which read through the cache, leave it out. Signing in
// and checking the current password ask for it with findFirst, from the database.
const OMIT = { password: true } as const

const pickWritable = (data: UserDto): Record<string, any> => Object.fromEntries(WRITABLE_FIELDS.filter((field) => data[field] !== undefined).map((field) => [field, data[field]]))

@Injectable()
export class UsersService implements IUsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cache: EntityCache
  ) {}

  /**
   * A page of users. Without the password hash, unless `select` asks for it. A lookup by ids (see idLookup) reads
   * through the cache.
   */
  async findMany(args: IFindManyArgs<Prisma.UserWhereInput> = {}): Promise<IConnection<UserDto>> {
    const ids = idLookup(args)

    if (ids) {
      return idLookupConnection(await this.cache.readMany(ENTITY, ids, async (missing) => (await this.prisma.user.findMany({ where: { id: { in: missing } }, omit: OMIT })).map(serialize)))
    }

    const { edges, pageInfo } = await paginate({ findMany: (query) => this.prisma.user.findMany((query.select ? query : { ...query, omit: OMIT }) as Prisma.UserFindManyArgs) }, args)

    return {
      pageInfo,
      edges: edges.map(({ node, cursor }) => ({ node: serialize(node), cursor }))
    }
  }

  /** The user, without the password hash, from the cache when it holds it. */
  async findUnique(id: string): Promise<UserDto | null> {
    return this.cache.read(ENTITY, id, async () => serialize(await this.prisma.user.findUnique({ where: { id }, omit: OMIT })))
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
      await this.cache.write(ENTITY, [id], () =>
        this.prisma.user.update({
          where: { id },
          data: { ...pickWritable(user), version: { increment: 1 } }
        })
      )
    )
  }

  async deleteMany({ where }: IWhereArgs<Prisma.UserWhereInput>): Promise<number> {
    requireWhere(where)

    let deleted = 0

    // In batches, each looking its ids up first, to uncache exactly the records it deletes; until a batch is not full
    for (;;) {
      const ids = (await this.prisma.user.findMany({ where, select: { id: true }, take: DELETE_BATCH_SIZE })).map(({ id }) => id)

      if (ids.length === 0) return deleted

      const { count } = await this.cache.write(ENTITY, ids, () => this.prisma.user.deleteMany({ where: { AND: [where, { id: { in: ids } }] } }))

      deleted += count

      if (ids.length < DELETE_BATCH_SIZE) return deleted
    }
  }
}
