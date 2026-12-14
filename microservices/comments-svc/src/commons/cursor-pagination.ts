import { OrderBy } from './query-args.interface'
import { IConnection, IEdge } from './cursor-pagination.interface'
import { ERROR_MESSAGES } from './error-messages'

export const DEFAULT_PAGE_SIZE = 25

/**
 * The subset of a Prisma model delegate that cursor pagination needs.
 */
export interface IPaginationDelegate<T> {
  findMany(args: Record<string, any>): Promise<T[]>
}

export interface IPaginateArgs {
  where?: Record<string, any>
  select?: Record<string, true>
  orderBy?: OrderBy[]
  take?: number
  before?: string
  after?: string
}

export class InvalidCursorError extends Error {
  constructor() {
    super(ERROR_MESSAGES.INVALID_CURSOR)
    this.name = InvalidCursorError.name
  }
}

export function encodeCursor(id: string): string {
  return Buffer.from(JSON.stringify({ id })).toString('base64url')
}

export function decodeCursor(cursor: string): string {
  try {
    const { id } = JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8'))

    if (typeof id !== 'string' || id.length === 0) throw new InvalidCursorError()

    return id
  } catch {
    throw new InvalidCursorError()
  }
}

/**
 * Relay-style cursor pagination on top of Prisma's native cursors.
 *
 * Results are always ordered by the requested fields and then by `id`, so the
 * order is stable and the cursor (the record id) is unique. One extra record
 * is fetched to tell whether another page exists in the direction of travel.
 * `take` defaults to DEFAULT_PAGE_SIZE.
 */
export async function paginate<T extends { id: string }>(delegate: IPaginationDelegate<T>, args: IPaginateArgs): Promise<IConnection<T>> {
  const { where, before, after } = args
  const take = args.take > 0 ? args.take : DEFAULT_PAGE_SIZE
  const orderBy: OrderBy[] = [...(args.orderBy || [])]

  if (!orderBy.some((order) => 'id' in order)) orderBy.push({ id: 'asc' })

  const select = args.select ? { ...args.select, id: true } : undefined
  const query: Record<string, any> = { where, select, orderBy }

  let records: T[]
  let hasNextPage: boolean
  let hasPreviousPage = false

  if (after) {
    records = await delegate.findMany({ ...query, cursor: { id: decodeCursor(after) }, skip: 1, take: take + 1 })
    hasPreviousPage = true
    hasNextPage = records.length > take
    records = records.slice(0, take)
  } else if (before) {
    records = await delegate.findMany({ ...query, cursor: { id: decodeCursor(before) }, skip: 1, take: -(take + 1) })
    hasNextPage = true
    hasPreviousPage = records.length > take
    records = records.slice(Math.max(records.length - take, 0))
  } else {
    records = await delegate.findMany({ ...query, take: take + 1 })
    hasNextPage = records.length > take
    records = records.slice(0, take)
  }

  const edges: IEdge<T>[] = records.map((node) => ({ node, cursor: encodeCursor(node.id) }))

  return {
    edges,
    pageInfo: {
      startCursor: edges.length > 0 ? edges[0].cursor : '',
      endCursor: edges.length > 0 ? edges[edges.length - 1].cursor : '',
      hasNextPage,
      hasPreviousPage
    }
  }
}
