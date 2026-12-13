import { Injectable } from '@nestjs/common'

import { Prisma } from '../generated/prisma/client'
import { PrismaService } from '../prisma/prisma.service'
import { EntityCache } from '../cache/entity-cache'
import { idLookup, idLookupConnection } from '../cache/id-lookup'
import { IPostsService } from './posts.interface'
import { IConnection } from '../commons/cursor-pagination.interface'
import { IFindFirstArgs, IFindManyArgs, IWhereArgs } from '../commons/query-args.interface'
import { paginate } from '../commons/cursor-pagination'
import { requireWhere } from '../commons/query-args'
import { notFound } from '../commons/rpc-errors'
import { serialize } from '../commons/serialize'

import { PostDto } from './post.dto'

const WRITABLE_FIELDS = ['title', 'body', 'published', 'author'] as const

const ENTITY = 'post'

/** How many records deleteMany looks up, uncaches and deletes at a time. */
export const DELETE_BATCH_SIZE = 1000

const pickWritable = (data: PostDto): Record<string, any> => Object.fromEntries(WRITABLE_FIELDS.filter((field) => data[field] !== undefined).map((field) => [field, data[field]]))

@Injectable()
export class PostsService implements IPostsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cache: EntityCache
  ) {}

  /** A page of posts. A lookup by ids (see idLookup) reads through the cache. */
  async findMany(args: IFindManyArgs<Prisma.PostWhereInput> = {}): Promise<IConnection<PostDto>> {
    const ids = idLookup(args)

    if (ids) {
      return idLookupConnection(await this.cache.readMany(ENTITY, ids, async (missing) => (await this.prisma.post.findMany({ where: { id: { in: missing } } })).map(serialize)))
    }

    const { edges, pageInfo } = await paginate(this.prisma.post, args)

    return {
      pageInfo,
      edges: edges.map(({ node, cursor }) => ({ node: serialize(node), cursor }))
    }
  }

  /** The post, from the cache when it holds it. */
  async findUnique(id: string): Promise<PostDto | null> {
    return this.cache.read(ENTITY, id, async () => serialize(await this.prisma.post.findUnique({ where: { id } })))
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
      await this.cache.write(ENTITY, [id], () =>
        this.prisma.post.update({
          where: { id },
          data: { ...pickWritable(post), version: { increment: 1 } }
        })
      )
    )

    return result
  }

  async deleteMany({ where }: IWhereArgs<Prisma.PostWhereInput>): Promise<number> {
    requireWhere(where)

    let deleted = 0

    // In batches, each looking its ids up first, to uncache exactly the records it deletes; until a batch is not full
    for (;;) {
      const ids = (await this.prisma.post.findMany({ where, select: { id: true }, take: DELETE_BATCH_SIZE })).map(({ id }) => id)

      if (ids.length === 0) return deleted

      const { count } = await this.cache.write(ENTITY, ids, () => this.prisma.post.deleteMany({ where: { AND: [where, { id: { in: ids } }] } }))

      deleted += count

      if (ids.length < DELETE_BATCH_SIZE) return deleted
    }
  }
}
