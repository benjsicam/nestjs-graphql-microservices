import { Controller, Inject } from '@nestjs/common'
import { GrpcMethod, RpcException } from '@nestjs/microservices'
import { Metadata, status } from '@grpc/grpc-js'
import { get, isEmpty } from 'lodash'

import { IBatchQuery, ICount, Iid, IQuery } from '../commons/commons.interface'
import { ICommentsService, ICommentUpdateInput } from './comments.interface'
import { IConnection } from '../commons/cursor-pagination.interface'
import { notFound } from '../commons/rpc-errors'
import { toBatchWheres, toFindManyArgs, toSelect, toWhere } from '../commons/query-args'

import { CommentDto } from './comment.dto'

@Controller()
export class CommentsController {
  constructor(@Inject('CommentsService') private readonly service: ICommentsService) {}

  @GrpcMethod('CommentsService', 'findMany')
  async findMany(query: IQuery): Promise<IConnection<CommentDto>> {
    return this.service.findMany(toFindManyArgs(query))
  }

  /** A page of records for each value of the batch's field, in the order of the values (see toBatchWheres). */
  @GrpcMethod('CommentsService', 'findManyBatch')
  async findManyBatch({ query, field, values }: IBatchQuery): Promise<{ results: IConnection<CommentDto>[] }> {
    const args = toFindManyArgs(query)
    const results = await Promise.all(toBatchWheres(field, values, args.where).map((where) => this.service.findMany({ ...args, where })))

    return { results }
  }

  @GrpcMethod('CommentsService', 'findUnique')
  async findUnique({ id }: Iid): Promise<CommentDto> {
    const result = await this.service.findUnique(id)

    if (isEmpty(result)) throw notFound()

    return result
  }

  @GrpcMethod('CommentsService', 'findFirst')
  async findFirst(query: IQuery): Promise<CommentDto> {
    const result = await this.service.findFirst({
      select: toSelect(query.select),
      where: toWhere(query.where)
    })

    if (isEmpty(result)) throw notFound()

    return result
  }

  @GrpcMethod('CommentsService', 'count')
  async count(query: IQuery): Promise<ICount> {
    const count: number = await this.service.count({ where: toWhere(query.where) })

    return { count }
  }

  @GrpcMethod('CommentsService', 'create')
  async create(data: CommentDto): Promise<CommentDto> {
    return this.service.create(data)
  }

  @GrpcMethod('CommentsService', 'update')
  async update(input: ICommentUpdateInput, metadata: Metadata): Promise<CommentDto> {
    const { id, data } = input
    const user: string = get(metadata.getMap(), 'user', '').toString()
    const comment = await this.service.findUnique(id)

    if (isEmpty(comment)) throw notFound()

    if (comment.author !== user) throw new RpcException({ code: status.PERMISSION_DENIED, message: 'You are not allowed to modify this comment.' })

    return this.service.update(id, data)
  }

  @GrpcMethod('CommentsService', 'deleteMany')
  async deleteMany(query: IQuery): Promise<ICount> {
    const count: number = await this.service.deleteMany({ where: toWhere(query.where) })

    return { count }
  }
}
