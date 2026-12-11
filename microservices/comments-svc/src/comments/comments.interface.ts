import { CommentDto } from './comment.dto'
import { IFindAndPaginateOptions, IFindAndPaginateResult, IFindOptions } from '../commons/find-and-paginate.interface'

export interface ICommentUpdateInput {
  id: string
  data: CommentDto
}

export interface ICommentsService {
  find(query?: IFindAndPaginateOptions): Promise<IFindAndPaginateResult<CommentDto>>
  findById(id: string): Promise<CommentDto | null>
  findOne(query?: IFindOptions): Promise<CommentDto | null>
  count(query?: IFindOptions): Promise<number>
  create(comment: CommentDto): Promise<CommentDto>
  update(id: string, comment: CommentDto): Promise<CommentDto>
  destroy(query?: IFindOptions): Promise<number>
}
