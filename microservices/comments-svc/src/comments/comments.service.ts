import { Injectable } from '@nestjs/common'

import { Prisma } from '../generated/prisma/client'
import { PrismaService } from '../prisma/prisma.service'
import { ICommentsService } from './comments.interface'
import { IConnection } from '../commons/cursor-pagination.interface'
import { IFindFirstArgs, IFindManyArgs, IWhereArgs } from '../commons/query-args.interface'
import { paginate } from '../commons/cursor-pagination'
import { requireWhere } from '../commons/query-args'
import { notFound } from '../commons/rpc-errors'
import { serialize } from '../commons/serialize'

import { CommentDto } from './comment.dto'

const WRITABLE_FIELDS = ['text', 'author', 'post'] as const

const pickWritable = (data: CommentDto): Record<string, any> => Object.fromEntries(WRITABLE_FIELDS.filter((field) => data[field] !== undefined).map((field) => [field, data[field]]))

@Injectable()
export class CommentsService implements ICommentsService {
  constructor(private readonly prisma: PrismaService) {}

  async findMany(args: IFindManyArgs<Prisma.CommentWhereInput> = {}): Promise<IConnection<CommentDto>> {
    const { edges, pageInfo } = await paginate(this.prisma.comment, args)

    return {
      pageInfo,
      edges: edges.map(({ node, cursor }) => ({ node: serialize(node), cursor }))
    }
  }

  async findUnique(id: string): Promise<CommentDto | null> {
    return serialize(await this.prisma.comment.findUnique({ where: { id } }))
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
      await this.prisma.comment.update({
        where: { id },
        data: { ...pickWritable(comment), version: { increment: 1 } }
      })
    )

    return result
  }

  async deleteMany({ where }: IWhereArgs<Prisma.CommentWhereInput>): Promise<number> {
    const { count } = await this.prisma.comment.deleteMany({ where: requireWhere(where) })

    return count
  }
}
