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
  constructor(private readonly prisma: PrismaService) {}

  async findMany(args: IFindManyArgs<Prisma.PostWhereInput> = {}): Promise<IConnection<PostDto>> {
    const { edges, pageInfo } = await paginate(this.prisma.post, args)

    return {
      pageInfo,
      edges: edges.map(({ node, cursor }) => ({ node: serialize(node), cursor }))
    }
  }

  async findUnique(id: string): Promise<PostDto | null> {
    return serialize(await this.prisma.post.findUnique({ where: { id } }))
  }

  async findFirst({ where, select }: IFindFirstArgs<Prisma.PostWhereInput> = {}): Promise<PostDto | null> {
    return serialize(await this.prisma.post.findFirst({ where, select }))
  }

  async count({ where }: IWhereArgs<Prisma.PostWhereInput> = {}): Promise<number> {
    return this.prisma.post.count({ where })
  }

  async create(post: PostDto): Promise<PostDto> {
    return serialize(await this.prisma.post.create({ data: pickWritable(post) as Prisma.PostCreateInput }))
  }

  async update(id: string, post: PostDto): Promise<PostDto> {
    const record = await this.prisma.post.findUnique({ where: { id }, select: { id: true } })

    if (!record) throw notFound()

    const result = serialize(
      await this.prisma.post.update({
        where: { id },
        data: { ...pickWritable(post), version: { increment: 1 } }
      })
    )

    return result
  }

  async deleteMany({ where }: IWhereArgs<Prisma.PostWhereInput>): Promise<number> {
    const { count } = await this.prisma.post.deleteMany({ where: requireWhere(where) })

    return count
  }
}
