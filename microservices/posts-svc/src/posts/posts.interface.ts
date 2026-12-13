import { Prisma } from '../generated/prisma/client'
import { IConnection } from '../commons/cursor-pagination.interface'
import { IFindFirstArgs, IFindManyArgs, IWhereArgs } from '../commons/query-args.interface'
import { PostDto } from './post.dto'

export interface IPostUpdateInput {
  id: string
  data: PostDto
}

export interface IPostsService {
  findMany(args?: IFindManyArgs<Prisma.PostWhereInput>): Promise<IConnection<PostDto>>
  findUnique(id: string): Promise<PostDto | null>
  findFirst(args?: IFindFirstArgs<Prisma.PostWhereInput>): Promise<PostDto | null>
  count(args?: IWhereArgs<Prisma.PostWhereInput>): Promise<number>
  create(post: PostDto): Promise<PostDto>
  update(id: string, post: PostDto): Promise<PostDto>
  deleteMany(args: IWhereArgs<Prisma.PostWhereInput>): Promise<number>
}
