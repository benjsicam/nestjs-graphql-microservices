import { Controller, Inject } from '@nestjs/common'
import { GrpcMethod, RpcException } from '@nestjs/microservices'
import { Metadata, status } from '@grpc/grpc-js'
import { get, isEmpty } from 'lodash'

import { IBatchQuery, ICount, Iid, IQuery } from '../commons/commons.interface'
import { IPostsService, IPostUpdateInput } from './posts.interface'
import { IConnection } from '../commons/cursor-pagination.interface'
import { notFound } from '../commons/rpc-errors'
import { toBatchWheres, toFindManyArgs, toSelect, toWhere } from '../commons/query-args'

import { PostDto } from './post.dto'

@Controller()
export class PostsController {
  constructor(@Inject('PostsService') private readonly service: IPostsService) {}

  @GrpcMethod('PostsService', 'findMany')
  async findMany(query: IQuery): Promise<IConnection<PostDto>> {
    return this.service.findMany(toFindManyArgs(query))
  }

  /** A page of records for each value of the batch's field, in the order of the values (see toBatchWheres). */
  @GrpcMethod('PostsService', 'findManyBatch')
  async findManyBatch({ query, field, values }: IBatchQuery): Promise<{ results: IConnection<PostDto>[] }> {
    const args = toFindManyArgs(query)
    const results = await Promise.all(toBatchWheres(field, values, args.where).map((where) => this.service.findMany({ ...args, where })))

    return { results }
  }

  @GrpcMethod('PostsService', 'findUnique')
  async findUnique({ id }: Iid): Promise<PostDto> {
    const result = await this.service.findUnique(id)

    if (isEmpty(result)) throw notFound()

    return result
  }

  @GrpcMethod('PostsService', 'findFirst')
  async findFirst(query: IQuery): Promise<PostDto> {
    const result = await this.service.findFirst({
      select: toSelect(query.select),
      where: toWhere(query.where)
    })

    if (isEmpty(result)) throw notFound()

    return result
  }

  @GrpcMethod('PostsService', 'count')
  async count(query: IQuery): Promise<ICount> {
    const count: number = await this.service.count({ where: toWhere(query.where) })

    return { count }
  }

  @GrpcMethod('PostsService', 'create')
  async create(data: PostDto): Promise<PostDto> {
    return this.service.create(data)
  }

  @GrpcMethod('PostsService', 'update')
  async update(input: IPostUpdateInput, metadata: Metadata): Promise<PostDto> {
    const { id, data } = input
    const user: string = get(metadata.getMap(), 'user', '').toString()
    const post = await this.service.findUnique(id)

    if (isEmpty(post)) throw notFound()

    if (post.author !== user) throw new RpcException({ code: status.PERMISSION_DENIED, message: 'You are not allowed to modify this post.' })

    return this.service.update(id, data)
  }

  @GrpcMethod('PostsService', 'deleteMany')
  async deleteMany(query: IQuery): Promise<ICount> {
    const count: number = await this.service.deleteMany({ where: toWhere(query.where) })

    return { count }
  }
}
