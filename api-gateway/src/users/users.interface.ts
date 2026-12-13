import { Observable } from 'rxjs'
import { Metadata } from '@grpc/grpc-js'

import { IId, IQuery, ICount } from '../commons/commons.interface'
import { User, UsersConnection } from '../graphql/typings'
import { UserDto } from './user.dto'

interface UpdateUserInput {
  id: string
  data: UserDto
}

export interface IUsersService {
  findMany(query: IQuery, metadata?: Metadata): Observable<UsersConnection>
  findUnique(id: IId, metadata?: Metadata): Observable<User>
  findFirst(query: IQuery, metadata?: Metadata): Observable<User>
  count(query: IQuery, metadata?: Metadata): Observable<ICount>
  create(input: UserDto, metadata?: Metadata): Observable<User>
  update(input: UpdateUserInput): Observable<User>
  deleteMany(query: IQuery, metadata?: Metadata): Observable<ICount>
}
