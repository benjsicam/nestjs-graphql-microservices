export type SortOrder = 'asc' | 'desc'

export type OrderBy = Record<string, SortOrder>

export interface IWhereArgs<Where = Record<string, any>> {
  where?: Where
}

export interface IFindFirstArgs<Where = Record<string, any>> extends IWhereArgs<Where> {
  select?: Record<string, true>
}

/**
 * Arguments for a Relay-style page of records: Prisma's `where`, `select` and `orderBy`,
 * plus the page size and the cursor to page after or before.
 */
export interface IFindManyArgs<Where = Record<string, any>> extends IFindFirstArgs<Where> {
  orderBy?: OrderBy[]
  take?: number
  before?: string
  after?: string
}
