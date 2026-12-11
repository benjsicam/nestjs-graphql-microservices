import { UserDto } from './user.dto'
import { IFindAndPaginateOptions, IFindAndPaginateResult, IFindOptions } from '../commons/find-and-paginate.interface'

export interface IUsersService {
  find(query?: IFindAndPaginateOptions): Promise<IFindAndPaginateResult<UserDto>>
  findById(id: string): Promise<UserDto | null>
  findOne(query?: IFindOptions): Promise<UserDto | null>
  count(query?: IFindOptions): Promise<number>
  create(user: UserDto): Promise<UserDto>
  update(id: string, user: UserDto): Promise<UserDto>
  destroy(query?: IFindOptions): Promise<number>
}
