import { PinoLogger } from 'nestjs-pino'
import { Injectable } from '@nestjs/common'

import { Prisma } from '../generated/prisma/client'
import { PrismaService } from '../prisma/prisma.service'
import { ICommentsService } from './comments.interface'
import { IFindAndPaginateOptions, IFindAndPaginateResult, IFindOptions } from '../commons/find-and-paginate.interface'
import { paginate } from '../commons/cursor-pagination'
import { toPrismaOrderBy, toPrismaSelect, toPrismaWhere } from '../commons/prisma-query'
import { notFound, requireWhere } from '../commons/rpc-errors'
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

  async find(query: IFindAndPaginateOptions = {}): Promise<IFindAndPaginateResult<CommentDto>> {
    this.logger.info('CommentsService#findAll.call %o', query)

    const { edges, pageInfo } = await paginate(this.prisma.comment, {
      where: toPrismaWhere(query.where),
      select: toPrismaSelect(query.attributes),
      orderBy: toPrismaOrderBy(query.order),
      limit: query.limit,
      before: query.before,
      after: query.after
    })

    const result: IFindAndPaginateResult<CommentDto> = {
      pageInfo,
      edges: edges.map(({ node, cursor }) => ({ node: serialize(node), cursor }))
    }

    this.logger.info('CommentsService#findAll.result %o', result)

    return result
  }

  async findById(id: string): Promise<CommentDto | null> {
    this.logger.info('CommentsService#findById.call %o', id)

    const result = serialize(await this.prisma.comment.findUnique({ where: { id } }))

    this.logger.info('CommentsService#findById.result %o', result)

    return result
  }

  async findOne(query: IFindOptions = {}): Promise<CommentDto | null> {
    this.logger.info('CommentsService#findOne.call %o', query)

    const result = serialize(
      await this.prisma.comment.findFirst({
        where: toPrismaWhere(query.where),
        select: toPrismaSelect(query.attributes)
      })
    )

    this.logger.info('CommentsService#findOne.result %o', result)

    return result
  }

  async count(query: IFindOptions = {}): Promise<number> {
    this.logger.info('CommentsService#count.call %o', query)

    const result: number = await this.prisma.comment.count({ where: toPrismaWhere(query.where) })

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

  async destroy(query: IFindOptions = {}): Promise<number> {
    this.logger.info('CommentsService#destroy.call %o', query)

    const { count } = await this.prisma.comment.deleteMany({ where: toPrismaWhere(requireWhere(query.where)) })

    this.logger.info('CommentsService#destroy.result %o', count)

    return count
  }
}
