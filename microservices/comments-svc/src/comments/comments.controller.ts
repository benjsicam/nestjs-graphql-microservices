import { PinoLogger } from 'nestjs-pino'
import { Controller, Inject } from '@nestjs/common'
import { GrpcMethod, RpcException } from '@nestjs/microservices'
import { Metadata, status } from '@grpc/grpc-js'
import { get, isEmpty } from 'lodash'

import { ICount, IQuery } from '../commons/commons.interface'
import { ICommentsService, ICommentUpdateInput } from './comments.interface'
import { IFindPayload } from '../commons/cursor-pagination.interface'
import { notFound } from '../commons/rpc-errors'
import { parseWhere } from '../commons/query-parser'

import { CommentDto } from './comment.dto'

@Controller()
export class CommentsController {
  constructor(
    @Inject('CommentsService') private readonly service: ICommentsService,
    private readonly logger: PinoLogger
  ) {
    logger.setContext(CommentsController.name)
  }

  @GrpcMethod('CommentsService', 'find')
  async find(query: IQuery): Promise<IFindPayload<CommentDto>> {
    this.logger.info('CommentsController#findAll.call %o', query)

    const result: IFindPayload<CommentDto> = await this.service.find({
      attributes: !isEmpty(query.select) ? ['id'].concat(query.select) : undefined,
      where: parseWhere(query.where),
      order: !isEmpty(query.orderBy) ? [query.orderBy] : undefined,
      limit: query.limit > 0 ? query.limit : 25,
      before: !isEmpty(query.before) ? query.before : undefined,
      after: !isEmpty(query.after) ? query.after : undefined
    })

    this.logger.info('CommentsController#findAll.result %o', result)

    return result
  }

  @GrpcMethod('CommentsService', 'findById')
  async findById({ id }: { id: string }): Promise<CommentDto> {
    this.logger.info('CommentsController#findById.call %o', id)

    const result = await this.service.findById(id)

    this.logger.info('CommentsController#findById.result %o', result)

    if (isEmpty(result)) throw notFound()

    return result
  }

  @GrpcMethod('CommentsService', 'findOne')
  async findOne(query: IQuery): Promise<CommentDto> {
    this.logger.info('CommentsController#findOne.call %o', query)

    const result = await this.service.findOne({
      attributes: !isEmpty(query.select) ? query.select : undefined,
      where: parseWhere(query.where)
    })

    this.logger.info('CommentsController#findOne.result %o', result)

    if (isEmpty(result)) throw notFound()

    return result
  }

  @GrpcMethod('CommentsService', 'count')
  async count(query: IQuery): Promise<ICount> {
    this.logger.info('CommentsController#count.call %o', query)

    const count: number = await this.service.count({ where: parseWhere(query.where) })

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
    const comment = await this.service.findById(id)

    if (isEmpty(comment)) throw notFound()

    if (comment.author !== user) throw new RpcException({ code: status.PERMISSION_DENIED, message: 'You are not allowed to modify this comment.' })

    const result = await this.service.update(id, data)

    this.logger.info('CommentsController#update.result %o', result)

    return result
  }

  @GrpcMethod('CommentsService', 'destroy')
  async destroy(query: IQuery): Promise<ICount> {
    this.logger.info('CommentsController#destroy.call %o', query)

    const count: number = await this.service.destroy({ where: parseWhere(query.where) })

    this.logger.info('CommentsController#destroy.result %o', count)

    return { count }
  }
}
