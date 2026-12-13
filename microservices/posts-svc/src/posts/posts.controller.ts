import { PinoLogger } from 'nestjs-pino'
import { Controller, Inject } from '@nestjs/common'
import { GrpcMethod, RpcException } from '@nestjs/microservices'
import { Metadata, status } from '@grpc/grpc-js'
import { get, isEmpty } from 'lodash'

import { ICount, Iid, IQuery } from '../commons/commons.interface'
import { IPostsService, IPostUpdateInput } from './posts.interface'
import { IConnection } from '../commons/cursor-pagination.interface'
import { notFound } from '../commons/rpc-errors'
import { toOrderBy, toSelect, toWhere } from '../commons/query-args'

import { PostDto } from './post.dto'

@Controller()
export class PostsController {
  constructor(
    @Inject('PostsService') private readonly service: IPostsService,
    private readonly logger: PinoLogger
  ) {
    logger.setContext(PostsController.name)
  }

  @GrpcMethod('PostsService', 'findMany')
  async findMany(query: IQuery): Promise<IConnection<PostDto>> {
    this.logger.info('PostsController#findMany.call %o', query)

    const result = await this.service.findMany({
      select: toSelect(query.select),
      where: toWhere(query.where),
      orderBy: toOrderBy(query.orderBy),
      take: query.take,
      before: query.before || undefined,
      after: query.after || undefined
    })

    this.logger.info('PostsController#findMany.result %o', result)

    return result
  }

  @GrpcMethod('PostsService', 'findUnique')
  async findUnique({ id }: Iid): Promise<PostDto> {
    this.logger.info('PostsController#findUnique.call %o', id)

    const result = await this.service.findUnique(id)

    this.logger.info('PostsController#findUnique.result %o', result)

    if (isEmpty(result)) throw notFound()

    return result
  }

  @GrpcMethod('PostsService', 'findFirst')
  async findFirst(query: IQuery): Promise<PostDto> {
    this.logger.info('PostsController#findFirst.call %o', query)

    const result = await this.service.findFirst({
      select: toSelect(query.select),
      where: toWhere(query.where)
    })

    this.logger.info('PostsController#findFirst.result %o', result)

    if (isEmpty(result)) throw notFound()

    return result
  }

  @GrpcMethod('PostsService', 'count')
  async count(query: IQuery): Promise<ICount> {
    this.logger.info('PostsController#count.call %o', query)

    const count: number = await this.service.count({ where: toWhere(query.where) })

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
    const post = await this.service.findUnique(id)

    if (isEmpty(post)) throw notFound()

    if (post.author !== user) throw new RpcException({ code: status.PERMISSION_DENIED, message: 'You are not allowed to modify this post.' })

    const result = await this.service.update(id, data)

    this.logger.info('PostsController#update.result %o', result)

    return result
  }

  @GrpcMethod('PostsService', 'deleteMany')
  async deleteMany(query: IQuery): Promise<ICount> {
    this.logger.info('PostsController#deleteMany.call %o', query)

    const count: number = await this.service.deleteMany({ where: toWhere(query.where) })

    this.logger.info('PostsController#deleteMany.result %o', count)

    return { count }
  }
}
