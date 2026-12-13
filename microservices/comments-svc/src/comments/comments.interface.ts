import { Prisma } from '../generated/prisma/client'
import { IConnection } from '../commons/cursor-pagination.interface'
import { IFindFirstArgs, IFindManyArgs, IWhereArgs } from '../commons/query-args.interface'
import { CommentDto } from './comment.dto'

export interface ICommentUpdateInput {
  id: string
  data: CommentDto
}

export interface ICommentsService {
  findMany(args?: IFindManyArgs<Prisma.CommentWhereInput>): Promise<IConnection<CommentDto>>
  findUnique(id: string): Promise<CommentDto | null>
  findFirst(args?: IFindFirstArgs<Prisma.CommentWhereInput>): Promise<CommentDto | null>
  count(args?: IWhereArgs<Prisma.CommentWhereInput>): Promise<number>
  create(comment: CommentDto): Promise<CommentDto>
  update(id: string, comment: CommentDto): Promise<CommentDto>
  deleteMany(args: IWhereArgs<Prisma.CommentWhereInput>): Promise<number>
}
