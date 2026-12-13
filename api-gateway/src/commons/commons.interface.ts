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

export interface ICount {
  count: number
}
