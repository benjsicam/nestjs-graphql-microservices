import { Controller, Inject } from '@nestjs/common'
import { GrpcMethod, RpcException } from '@nestjs/microservices'
import { Metadata, status } from '@grpc/grpc-js'
import { get, isEmpty } from 'lodash'

import { IBatchQuery, ICount, Iid, IQuery } from '../commons/commons.interface'
import { ICommentsService, ICommentUpdateInput, IPostVisibility } from './comments.interface'
import { IConnection } from '../commons/cursor-pagination.interface'
import { notFound } from '../commons/rpc-errors'
import { toBatchWheres, toFindManyArgs, toSelect, toWhere } from '../commons/query-args'

import { CommentDto } from './comment.dto'
import { COMMENTS_SERVICE } from './comments.constants'
import { RPC_METHODS, USER_METADATA_KEY } from '../commons/grpc.constants'
import { ERROR_MESSAGES } from '../commons/error-messages'

@Controller()
export class CommentsController {
  constructor(@Inject(COMMENTS_SERVICE) private readonly service: ICommentsService) {}

  @GrpcMethod(COMMENTS_SERVICE, RPC_METHODS.FIND_MANY)
  async findMany(query: IQuery): Promise<IConnection<CommentDto>> {
    return this.service.findMany(toFindManyArgs(query))
  }

  /** A page of records for each value of the batch's field, in the order of the values (see toBatchWheres). */
  @GrpcMethod(COMMENTS_SERVICE, RPC_METHODS.FIND_MANY_BATCH)
  async findManyBatch({ query, field, values }: IBatchQuery): Promise<{ results: IConnection<CommentDto>[] }> {
    const args = toFindManyArgs(query)
    const results = await Promise.all(toBatchWheres(field, values, args.where).map((where) => this.service.findMany({ ...args, where })))

    return { results }
  }

  @GrpcMethod(COMMENTS_SERVICE, RPC_METHODS.FIND_UNIQUE)
  async findUnique({ id }: Iid): Promise<CommentDto> {
    const result = await this.service.findUnique(id)

    if (isEmpty(result)) throw notFound()

    return result
  }

  @GrpcMethod(COMMENTS_SERVICE, RPC_METHODS.FIND_FIRST)
  async findFirst(query: IQuery): Promise<CommentDto> {
    const result = await this.service.findFirst({
      select: toSelect(query.select),
      where: toWhere(query.where)
    })

    if (isEmpty(result)) throw notFound()

    return result
  }

  @GrpcMethod(COMMENTS_SERVICE, RPC_METHODS.COUNT)
  async count(query: IQuery): Promise<ICount> {
    const count: number = await this.service.count({ where: toWhere(query.where) })

    return { count }
  }

  @GrpcMethod(COMMENTS_SERVICE, RPC_METHODS.CREATE)
  async create(data: CommentDto): Promise<CommentDto> {
    return this.service.create(data)
  }

  @GrpcMethod(COMMENTS_SERVICE, RPC_METHODS.UPDATE)
  async update(input: ICommentUpdateInput, metadata: Metadata): Promise<CommentDto> {
    const { id, data } = input
    const user: string = get(metadata.getMap(), USER_METADATA_KEY, '').toString()
    const comment = await this.service.findUnique(id)

    if (isEmpty(comment)) throw notFound()

    if (comment.author !== user) throw new RpcException({ code: status.PERMISSION_DENIED, message: ERROR_MESSAGES.NOT_ALLOWED })

    return this.service.update(id, data)
  }

  @GrpcMethod(COMMENTS_SERVICE, RPC_METHODS.DELETE_MANY)
  async deleteMany(query: IQuery): Promise<ICount> {
    const count: number = await this.service.deleteMany({ where: toWhere(query.where) })

    return { count }
  }

  @GrpcMethod(COMMENTS_SERVICE, RPC_METHODS.SET_POST_VISIBILITY)
  async setPostVisibility({ post, draft, author }: IPostVisibility): Promise<ICount> {
    if (isEmpty(post) || isEmpty(author)) throw new RpcException({ code: status.INVALID_ARGUMENT, message: ERROR_MESSAGES.INVALID_DATA })

    return { count: await this.service.setPostVisibility({ post, draft: draft === true, author }) }
  }
}
