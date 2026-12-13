import { PinoLogger } from 'nestjs-pino'
import { Controller, Inject } from '@nestjs/common'
import { GrpcMethod, RpcException } from '@nestjs/microservices'
import { Metadata, status } from '@grpc/grpc-js'
import { get, isEmpty } from 'lodash'

import { ICount, Iid, IQuery } from '../commons/commons.interface'
import { ICommentsService, ICommentUpdateInput } from './comments.interface'
import { IConnection } from '../commons/cursor-pagination.interface'
import { notFound } from '../commons/rpc-errors'
import { toOrderBy, toSelect, toWhere } from '../commons/query-args'

import { CommentDto } from './comment.dto'

@Controller()
export class CommentsController {
  constructor(
    @Inject('CommentsService') private readonly service: ICommentsService,
    private readonly logger: PinoLogger
  ) {
    logger.setContext(CommentsController.name)
  }

  @GrpcMethod('CommentsService', 'findMany')
  async findMany(query: IQuery): Promise<IConnection<CommentDto>> {
    this.logger.info('CommentsController#findMany.call %o', query)

    const result = await this.service.findMany({
      select: toSelect(query.select),
      where: toWhere(query.where),
      orderBy: toOrderBy(query.orderBy),
      take: query.take,
      before: query.before || undefined,
      after: query.after || undefined
    })

    this.logger.info('CommentsController#findMany.result %o', result)

    return result
  }

  @GrpcMethod('CommentsService', 'findUnique')
  async findUnique({ id }: Iid): Promise<CommentDto> {
    this.logger.info('CommentsController#findUnique.call %o', id)

    const result = await this.service.findUnique(id)

    this.logger.info('CommentsController#findUnique.result %o', result)

    if (isEmpty(result)) throw notFound()

    return result
  }

  @GrpcMethod('CommentsService', 'findFirst')
  async findFirst(query: IQuery): Promise<CommentDto> {
    this.logger.info('CommentsController#findFirst.call %o', query)

    const result = await this.service.findFirst({
      select: toSelect(query.select),
      where: toWhere(query.where)
    })

    this.logger.info('CommentsController#findFirst.result %o', result)

    if (isEmpty(result)) throw notFound()

    return result
  }

  @GrpcMethod('CommentsService', 'count')
  async count(query: IQuery): Promise<ICount> {
    this.logger.info('CommentsController#count.call %o', query)

    const count: number = await this.service.count({ where: toWhere(query.where) })

    this.logger.info('CommentsController#count.result %o', count)

    return { count }
  }

  @GrpcMethod('CommentsService', 'create')
  async create(data: CommentDto): Promise<CommentDto> {
    this.logger.info('CommentsController#create.call %o', data)

    const result = await this.service.create(data)

    this.logger.info('CommentsController#create.result %o', result)

    return result
  }

  @GrpcMethod('CommentsService', 'update')
  async update(input: ICommentUpdateInput, metadata: Metadata): Promise<CommentDto> {
    this.logger.info('CommentsController#update.call %o %o', input, metadata.getMap())

    const { id, data } = input
    const user: string = get(metadata.getMap(), 'user', '').toString()
    const comment = await this.service.findUnique(id)

    if (isEmpty(comment)) throw notFound()

    if (comment.author !== user) throw new RpcException({ code: status.PERMISSION_DENIED, message: 'You are not allowed to modify this comment.' })

    const result = await this.service.update(id, data)

    this.logger.info('CommentsController#update.result %o', result)

    return result
  }

  @GrpcMethod('CommentsService', 'deleteMany')
  async deleteMany(query: IQuery): Promise<ICount> {
    this.logger.info('CommentsController#deleteMany.call %o', query)

    const count: number = await this.service.deleteMany({ where: toWhere(query.where) })

    this.logger.info('CommentsController#deleteMany.result %o', count)

    return { count }
  }
}
