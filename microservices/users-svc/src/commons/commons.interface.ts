export interface Iid {
  id: string
}

/**
 * The `commons.Query` message: Prisma query arguments as they travel over gRPC.
 * `where` and `orderBy` are JSON-encoded Prisma inputs, for example
 * `{"name":{"contains":"jane","mode":"insensitive"}}` and `[{"createdAt":"desc"}]`.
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
 * The `commons.BatchQuery` message: one findMany per value, each with the query's where ANDed with `field` equal to
 * the value (see toBatchWheres).
 */
export interface IBatchQuery {
  query?: IQuery
  field: string
  values?: string[]
}

export interface ICount {
  count: number
}
