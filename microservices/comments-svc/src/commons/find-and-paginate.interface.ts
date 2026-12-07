import { FindAttributeOptions, OrderItem, WhereOptions } from 'sequelize'
import { PaginationConnection } from 'sequelize-cursor-pagination'

export interface IFindAndPaginateOptions {
  attributes?: FindAttributeOptions
  where?: WhereOptions
  order?: OrderItem[]
  limit?: number
  before?: string
  after?: string
}

export type IFindAndPaginateResult<T> = PaginationConnection<T>
