import { Observable } from 'rxjs'
import { Metadata } from '@grpc/grpc-js'

import { IId, IQuery, ICount } from '../commons/commons.interface'
import { CommentsConnection, Comment } from '../graphql/typings'
import { CommentDto } from './comment.dto'

interface IUpdateCommentInput {
  id: string
  data: CommentDto
}

export interface ICommentsService {
  findMany(query: IQuery, metadata?: Metadata): Observable<CommentsConnection>
  findUnique(id: IId, metadata?: Metadata): Observable<Comment>
  findFirst(query: IQuery, metadata?: Metadata): Observable<Comment>
  count(query: IQuery, metadata?: Metadata): Observable<ICount>
  create(input: CommentDto, metadata?: Metadata): Observable<Comment>
  update(input: IUpdateCommentInput, metadata?: Metadata): Observable<Comment>
  deleteMany(query: IQuery, metadata?: Metadata): Observable<ICount>
}
