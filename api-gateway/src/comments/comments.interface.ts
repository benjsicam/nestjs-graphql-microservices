import { Observable } from 'rxjs'
import { Metadata } from '@grpc/grpc-js'

import { IBatchQuery, IId, IQuery, ICount } from '../commons/commons.interface'
import { CommentsConnection, Comment } from './comment.model'
import { CommentDto } from './comment.dto'

interface IUpdateCommentInput {
  id: string
  data: CommentDto
}

/** Whether a post is a draft, and who wrote it, for every comment on it. */
export interface IPostVisibility {
  post: string
  draft: boolean
  author: string
}

export interface ICommentsService {
  findMany(query: IQuery, metadata?: Metadata): Observable<CommentsConnection>
  findManyBatch(batch: IBatchQuery, metadata?: Metadata): Observable<{ results: CommentsConnection[] }>
  findUnique(id: IId, metadata?: Metadata): Observable<Comment>
  findFirst(query: IQuery, metadata?: Metadata): Observable<Comment>
  count(query: IQuery, metadata?: Metadata): Observable<ICount>
  create(input: CommentDto, metadata?: Metadata): Observable<Comment>
  update(input: IUpdateCommentInput, metadata?: Metadata): Observable<Comment>
  deleteMany(query: IQuery, metadata?: Metadata): Observable<ICount>
  setPostVisibility(visibility: IPostVisibility, metadata?: Metadata): Observable<ICount>
}
