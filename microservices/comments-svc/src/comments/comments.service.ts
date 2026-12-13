import { Injectable } from '@nestjs/common'

import { Prisma } from '../generated/prisma/client'
import { PrismaService } from '../prisma/prisma.service'
import { EntityCache } from '../cache/entity-cache'
import { idLookup, idLookupConnection } from '../cache/id-lookup'
import { ICommentsService } from './comments.interface'
import { IConnection } from '../commons/cursor-pagination.interface'
import { IFindFirstArgs, IFindManyArgs, IWhereArgs } from '../commons/query-args.interface'
import { paginate } from '../commons/cursor-pagination'
import { requireWhere } from '../commons/query-args'
import { notFound } from '../commons/rpc-errors'
import { serialize } from '../commons/serialize'

import { CommentDto } from './comment.dto'

const WRITABLE_FIELDS = ['text', 'author', 'post'] as const

const ENTITY = 'comment'

const pickWritable = (data: CommentDto): Record<string, any> => Object.fromEntries(WRITABLE_FIELDS.filter((field) => data[field] !== undefined).map((field) => [field, data[field]]))

@Injectable()
export class CommentsService implements ICommentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cache: EntityCache
  ) {}

  /** A page of comments. A lookup by ids (see idLookup) reads through the cache. */
  async findMany(args: IFindManyArgs<Prisma.CommentWhereInput> = {}): Promise<IConnection<CommentDto>> {
    const ids = idLookup(args)

    if (ids) {
      return idLookupConnection(await this.cache.readMany(ENTITY, ids, async (missing) => (await this.prisma.comment.findMany({ where: { id: { in: missing } } })).map(serialize)))
    }

    const { edges, pageInfo } = await paginate(this.prisma.comment, args)

    return {
      pageInfo,
      edges: edges.map(({ node, cursor }) => ({ node: serialize(node), cursor }))
    }
  }

  /** The comment, from the cache when it holds it. */
  async findUnique(id: string): Promise<CommentDto | null> {
    return this.cache.read(ENTITY, id, async () => serialize(await this.prisma.comment.findUnique({ where: { id } })))
  }

  async findFirst({ where, select }: IFindFirstArgs<Prisma.CommentWhereInput> = {}): Promise<CommentDto | null> {
    return serialize(await this.prisma.comment.findFirst({ where, select }))
  }

  async count({ where }: IWhereArgs<Prisma.CommentWhereInput> = {}): Promise<number> {
    return this.prisma.comment.count({ where })
  }

  async create(comment: CommentDto): Promise<CommentDto> {
    return serialize(await this.prisma.comment.create({ data: pickWritable(comment) as Prisma.CommentCreateInput }))
  }

  async update(id: string, comment: CommentDto): Promise<CommentDto> {
    const record = await this.prisma.comment.findUnique({ where: { id }, select: { id: true } })

    if (!record) throw notFound()

    const result = serialize(
      await this.cache.write(ENTITY, [id], () =>
        this.prisma.comment.update({
          where: { id },
          data: { ...pickWritable(comment), version: { increment: 1 } }
        })
      )
    )

    return result
  }

  async deleteMany({ where }: IWhereArgs<Prisma.CommentWhereInput>): Promise<number> {
    // The ids first, to uncache exactly the records that are deleted
    const ids = (await this.prisma.comment.findMany({ where: requireWhere(where), select: { id: true } })).map(({ id }) => id)

    if (ids.length === 0) return 0

    const { count } = await this.cache.write(ENTITY, ids, () => this.prisma.comment.deleteMany({ where: { AND: [where, { id: { in: ids } }] } }))

    return count
  }
}
