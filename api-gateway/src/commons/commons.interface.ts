export interface IId {
  id: string
}

/**
 * The `commons.Query` gRPC message: Prisma query arguments, with `where` and
 * `orderBy` JSON-encoded.
 */
export interface IQuery {
  select?: string[]
  where?: string
  orderBy?: string
  take?: number
  before?: string
  after?: string
}

/**
 * The `commons.BatchQuery` gRPC message: one findMany per value, each with the query's where ANDed with `field` equal
 * to the value.
 */
export interface IBatchQuery {
  query: IQuery
  field: string
  values: string[]
}

export interface ICount {
  count: number
}
