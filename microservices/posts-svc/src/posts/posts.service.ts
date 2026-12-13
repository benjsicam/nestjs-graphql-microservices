import { PinoLogger } from 'nestjs-pino'
import { Injectable } from '@nestjs/common'

import { Prisma } from '../generated/prisma/client'
import { PrismaService } from '../prisma/prisma.service'
import { IPostsService } from './posts.interface'
import { IConnection } from '../commons/cursor-pagination.interface'
import { IFindFirstArgs, IFindManyArgs, IWhereArgs } from '../commons/query-args.interface'
import { paginate } from '../commons/cursor-pagination'
import { requireWhere } from '../commons/query-args'
import { notFound } from '../commons/rpc-errors'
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

  async findMany(args: IFindManyArgs<Prisma.PostWhereInput> = {}): Promise<IConnection<PostDto>> {
    this.logger.info('PostsService#findMany.call %o', args)

    const { edges, pageInfo } = await paginate(this.prisma.post, args)

    const result: IConnection<PostDto> = {
      pageInfo,
      edges: edges.map(({ node, cursor }) => ({ node: serialize(node), cursor }))
    }

    this.logger.info('PostsService#findMany.result %o', result)

    return result
  }

  async findUnique(id: string): Promise<PostDto | null> {
    this.logger.info('PostsService#findUnique.call %o', id)

    const result = serialize(await this.prisma.post.findUnique({ where: { id } }))

    this.logger.info('PostsService#findUnique.result %o', result)

    return result
  }

  async findFirst({ where, select }: IFindFirstArgs<Prisma.PostWhereInput> = {}): Promise<PostDto | null> {
    this.logger.info('PostsService#findFirst.call %o', { where, select })

    const result = serialize(await this.prisma.post.findFirst({ where, select }))

    this.logger.info('PostsService#findFirst.result %o', result)

    return result
  }

  async count({ where }: IWhereArgs<Prisma.PostWhereInput> = {}): Promise<number> {
    this.logger.info('PostsService#count.call %o', where)

    const result: number = await this.prisma.post.count({ where })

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

  async deleteMany({ where }: IWhereArgs<Prisma.PostWhereInput>): Promise<number> {
    this.logger.info('PostsService#deleteMany.call %o', where)

    const { count } = await this.prisma.post.deleteMany({ where: requireWhere(where) })

    this.logger.info('PostsService#deleteMany.result %o', count)

    return count
  }
}
