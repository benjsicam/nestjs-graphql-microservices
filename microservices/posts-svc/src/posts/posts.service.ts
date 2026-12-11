import { PinoLogger } from 'nestjs-pino'
import { Injectable } from '@nestjs/common'

import { Prisma } from '../generated/prisma/client'
import { PrismaService } from '../prisma/prisma.service'
import { IPostsService } from './posts.interface'
import { IFindAndPaginateOptions, IFindAndPaginateResult, IFindOptions } from '../commons/find-and-paginate.interface'
import { paginate } from '../commons/cursor-pagination'
import { toPrismaOrderBy, toPrismaSelect, toPrismaWhere } from '../commons/prisma-query'
import { notFound, requireWhere } from '../commons/rpc-errors'
import { serialize } from '../commons/serialize'

import { PostDto } from './post.dto'

const WRITABLE_FIELDS = ['title', 'body', 'published', 'author'] as const

const pickWritable = (data: PostDto): Record<string, any> => Object.fromEntries(WRITABLE_FIELDS.filter((field) => data[field] !== undefined).map((field) => [field, data[field]]))

@Injectable()
export class PostsService implements IPostsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly logger: PinoLogger
  ) {
    logger.setContext(PostsService.name)
  }

  async find(query: IFindAndPaginateOptions = {}): Promise<IFindAndPaginateResult<PostDto>> {
    this.logger.info('PostsService#findAll.call %o', query)

    const { edges, pageInfo } = await paginate(this.prisma.post, {
      where: toPrismaWhere(query.where),
      select: toPrismaSelect(query.attributes),
      orderBy: toPrismaOrderBy(query.order),
      limit: query.limit,
      before: query.before,
      after: query.after
    })

    const result: IFindAndPaginateResult<PostDto> = {
      pageInfo,
      edges: edges.map(({ node, cursor }) => ({ node: serialize(node), cursor }))
    }

    this.logger.info('PostsService#findAll.result %o', result)

    return result
  }

  async findById(id: string): Promise<PostDto | null> {
    this.logger.info('PostsService#findById.call %o', id)

    const result = serialize(await this.prisma.post.findUnique({ where: { id } }))

    this.logger.info('PostsService#findById.result %o', result)

    return result
  }

  async findOne(query: IFindOptions = {}): Promise<PostDto | null> {
    this.logger.info('PostsService#findOne.call %o', query)

    const result = serialize(
      await this.prisma.post.findFirst({
        where: toPrismaWhere(query.where),
        select: toPrismaSelect(query.attributes)
      })
    )

    this.logger.info('PostsService#findOne.result %o', result)

    return result
  }

  async count(query: IFindOptions = {}): Promise<number> {
    this.logger.info('PostsService#count.call %o', query)

    const result: number = await this.prisma.post.count({ where: toPrismaWhere(query.where) })

    this.logger.info('PostsService#count.result %o', result)

    return result
  }

  async create(post: PostDto): Promise<PostDto> {
    this.logger.info('PostsService#create.call %o', post)

    const result = serialize(await this.prisma.post.create({ data: pickWritable(post) as Prisma.PostCreateInput }))

    this.logger.info('PostsService#create.result %o', result)

    return result
  }

  async update(id: string, post: PostDto): Promise<PostDto> {
    this.logger.info('PostsService#update.call %o', post)

    const record = await this.prisma.post.findUnique({ where: { id }, select: { id: true } })

    if (!record) throw notFound()

    const result = serialize(
      await this.prisma.post.update({
        where: { id },
        data: { ...pickWritable(post), version: { increment: 1 } }
      })
    )

    this.logger.info('PostsService#update.result %o', result)

    return result
  }

  async destroy(query: IFindOptions = {}): Promise<number> {
    this.logger.info('PostsService#destroy.call %o', query)

    const { count } = await this.prisma.post.deleteMany({ where: toPrismaWhere(requireWhere(query.where)) })

    this.logger.info('PostsService#destroy.result %o', count)

    return count
  }
}
