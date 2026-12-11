import { IPaginateResult } from './cursor-pagination'

/**
 * Query options in the format the gRPC controllers receive from the gateway.
 * `where` uses the Sequelize operator-alias dialect and is translated to Prisma by the services.
 */
export interface IFindOptions {
  attributes?: string[]
  where?: Record<string, any>
}

export interface IFindAndPaginateOptions extends IFindOptions {
  order?: string[][]
  limit?: number
  before?: string
  after?: string
}

export type IFindAndPaginateResult<T> = IPaginateResult<T>
