import { PinoLogger } from 'nestjs-pino'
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
  constructor(
    private readonly prisma: PrismaService,
    private readonly logger: PinoLogger
  ) {
    logger.setContext(CommentsService.name)
  }

  async findMany(args: IFindManyArgs<Prisma.CommentWhereInput> = {}): Promise<IConnection<CommentDto>> {
    this.logger.info('CommentsService#findMany.call %o', args)

    const { edges, pageInfo } = await paginate(this.prisma.comment, args)

    const result: IConnection<CommentDto> = {
      pageInfo,
      edges: edges.map(({ node, cursor }) => ({ node: serialize(node), cursor }))
    }

    this.logger.info('CommentsService#findMany.result %o', result)

    return result
  }

  async findUnique(id: string): Promise<CommentDto | null> {
    this.logger.info('CommentsService#findUnique.call %o', id)

    const result = serialize(await this.prisma.comment.findUnique({ where: { id } }))

    this.logger.info('CommentsService#findUnique.result %o', result)

    return result
  }

  async findFirst({ where, select }: IFindFirstArgs<Prisma.CommentWhereInput> = {}): Promise<CommentDto | null> {
    this.logger.info('CommentsService#findFirst.call %o', { where, select })

    const result = serialize(await this.prisma.comment.findFirst({ where, select }))

    this.logger.info('CommentsService#findFirst.result %o', result)

    return result
  }

  async count({ where }: IWhereArgs<Prisma.CommentWhereInput> = {}): Promise<number> {
    this.logger.info('CommentsService#count.call %o', where)

    const result: number = await this.prisma.comment.count({ where })

    this.logger.info('CommentsService#count.result %o', result)

    return result
  }

  async create(comment: CommentDto): Promise<CommentDto> {
    this.logger.info('CommentsService#create.call %o', comment)

    const result = serialize(await this.prisma.comment.create({ data: pickWritable(comment) as Prisma.CommentCreateInput }))

    this.logger.info('CommentsService#create.result %o', result)

    return result
  }

  async update(id: string, comment: CommentDto): Promise<CommentDto> {
    this.logger.info('CommentsService#update.call %o', comment)

    const record = await this.prisma.comment.findUnique({ where: { id }, select: { id: true } })

    if (!record) throw notFound()

    const result = serialize(
      await this.prisma.comment.update({
        where: { id },
        data: { ...pickWritable(comment), version: { increment: 1 } }
      })
    )

    this.logger.info('CommentsService#update.result %o', result)

    return result
  }

  async deleteMany({ where }: IWhereArgs<Prisma.CommentWhereInput>): Promise<number> {
    this.logger.info('CommentsService#deleteMany.call %o', where)

    const { count } = await this.prisma.comment.deleteMany({ where: requireWhere(where) })

    this.logger.info('CommentsService#deleteMany.result %o', count)

    return count
  }
}
