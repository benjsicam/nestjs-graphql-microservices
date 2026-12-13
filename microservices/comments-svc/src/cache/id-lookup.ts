import { isEmpty } from 'lodash'

import { DEFAULT_PAGE_SIZE, encodeCursor } from '../commons/cursor-pagination'
import { IConnection } from '../commons/cursor-pagination.interface'
import { IFindManyArgs } from '../commons/query-args.interface'

const isPlainObject = (value: unknown): value is Record<string, any> => typeof value === 'object' && value !== null && !Array.isArray(value)

const hasOnlyKey = (value: Record<string, any>, key: string): boolean => Object.keys(value).length === 1 && key in value

/**
 * The ids of a findMany that only looks records up by id, as the gateway's DataLoaders do: `where` is exactly
 * `{ id: { in: [...] } }`, without select, orderBy or cursor, and the page holds every id. Such a call can be answered
 * from the cache (see EntityCache.readMany). Undefined for any other findMany.
 */
export function idLookup({ where, select, orderBy, take, before, after }: IFindManyArgs): string[] | undefined {
  if (select || !isEmpty(orderBy) || before || after) return undefined

  if (!isPlainObject(where) || !hasOnlyKey(where, 'id') || !isPlainObject(where.id) || !hasOnlyKey(where.id, 'in')) return undefined

  const list: unknown = where.id.in

  if (!Array.isArray(list) || !list.every((id) => typeof id === 'string')) return undefined

  const ids = [...new Set(list as string[])]

  return ids.length <= (take > 0 ? take : DEFAULT_PAGE_SIZE) ? ids : undefined
}

/** The page that findMany answers an id lookup with: every record found, in id order, as Prisma would sort them. */
export function idLookupConnection<T extends { id: string }>(records: T[]): IConnection<T> {
  const edges = [...records].sort((a, b) => (a.id < b.id ? -1 : 1)).map((node) => ({ node, cursor: encodeCursor(node.id) }))

  return {
    edges,
    pageInfo: {
      startCursor: edges.length > 0 ? edges[0].cursor : '',
      endCursor: edges.length > 0 ? edges[edges.length - 1].cursor : '',
      hasNextPage: false,
      hasPreviousPage: false
    }
  }
}
