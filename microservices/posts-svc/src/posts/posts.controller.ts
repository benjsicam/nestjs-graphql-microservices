import { PinoLogger } from 'nestjs-pino'
import { Controller, Inject } from '@nestjs/common'
import { GrpcMethod, RpcException } from '@nestjs/microservices'
import { Metadata, status } from '@grpc/grpc-js'
import { get, isEmpty } from 'lodash'

import { ICount, IQuery } from '../commons/commons.interface'
import { IPostsService, IPostUpdateInput } from './posts.interface'
import { IFindPayload } from '../commons/cursor-pagination.interface'
import { notFound } from '../commons/rpc-errors'
import { parseWhere } from '../commons/query-parser'

import { PostDto } from './post.dto'

@Controller()
export class PostsController {
  constructor(
    @Inject('PostsService') private readonly service: IPostsService,
    private readonly logger: PinoLogger
  ) {
    logger.setContext(PostsController.name)
  }

  @GrpcMethod('PostsService', 'find')
  async find(query: IQuery): Promise<IFindPayload<PostDto>> {
    this.logger.info('PostsController#findAll.call %o', query)

    const result: IFindPayload<PostDto> = await this.service.find({
      attributes: !isEmpty(query.select) ? ['id'].concat(query.select) : undefined,
      where: parseWhere(query.where),
      order: !isEmpty(query.orderBy) ? [query.orderBy] : undefined,
      limit: query.limit > 0 ? query.limit : 25,
      before: !isEmpty(query.before) ? query.before : undefined,
      after: !isEmpty(query.after) ? query.after : undefined
    })

    this.logger.info('PostsController#findAll.result %o', result)

    return result
  }

  @GrpcMethod('PostsService', 'findById')
  async findById({ id }: { id: string }): Promise<PostDto> {
    this.logger.info('PostsController#findById.call %o', id)

    const result = await this.service.findById(id)

    this.logger.info('PostsController#findById.result %o', result)

    if (isEmpty(result)) throw notFound()

    return result
  }

  @GrpcMethod('PostsService', 'findOne')
  async findOne(query: IQuery): Promise<PostDto> {
    this.logger.info('PostsController#findOne.call %o', query)

    const result = await this.service.findOne({
      attributes: !isEmpty(query.select) ? query.select : undefined,
      where: parseWhere(query.where)
    })

    this.logger.info('PostsController#findOne.result %o', result)

    if (isEmpty(result)) throw notFound()

    return result
  }

  @GrpcMethod('PostsService', 'count')
  async count(query: IQuery): Promise<ICount> {
    this.logger.info('PostsController#count.call %o', query)

    const count: number = await this.service.count({ where: parseWhere(query.where) })

    this.logger.info('PostsController#count.result %o', count)

    return { count }
  }

  @GrpcMethod('PostsService', 'create')
  async create(data: PostDto): Promise<PostDto> {
    this.logger.info('PostsController#create.call %o', data)

    const result = await this.service.create(data)

    this.logger.info('PostsController#create.result %o', result)

    return result
  }

  @GrpcMethod('PostsService', 'update')
  async update(input: IPostUpdateInput, metadata: Metadata): Promise<PostDto> {
    this.logger.info('PostsController#update.call %o %o', input, metadata.getMap())

    const { id, data } = input
    const user: string = get(metadata.getMap(), 'user', '').toString()
    const post = await this.service.findById(id)

    if (isEmpty(post)) throw notFound()

    if (post.author !== user) throw new RpcException({ code: status.PERMISSION_DENIED, message: 'You are not allowed to modify this post.' })

    const result = await this.service.update(id, data)

    this.logger.info('PostsController#update.result %o', result)

    return result
  }

  @GrpcMethod('PostsService', 'destroy')
  async destroy(query: IQuery): Promise<ICount> {
    this.logger.info('PostsController#destroy.call %o', query)

    const count: number = await this.service.destroy({ where: parseWhere(query.where) })

    this.logger.info('PostsController#destroy.result %o', count)

    return { count }
  }
}
