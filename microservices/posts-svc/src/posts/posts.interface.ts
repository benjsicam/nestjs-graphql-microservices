import { PostDto } from './post.dto'
import { IFindAndPaginateOptions, IFindAndPaginateResult, IFindOptions } from '../commons/find-and-paginate.interface'

export interface IPostUpdateInput {
  id: string
  data: PostDto
}

export interface IPostsService {
  find(query?: IFindAndPaginateOptions): Promise<IFindAndPaginateResult<PostDto>>
  findById(id: string): Promise<PostDto | null>
  findOne(query?: IFindOptions): Promise<PostDto | null>
  count(query?: IFindOptions): Promise<number>
  create(post: PostDto): Promise<PostDto>
  update(id: string, post: PostDto): Promise<PostDto>
  destroy(query?: IFindOptions): Promise<number>
}
