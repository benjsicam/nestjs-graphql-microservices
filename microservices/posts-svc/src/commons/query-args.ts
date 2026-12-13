import { isEmpty } from 'lodash'

import { IQuery } from './commons.interface'
import { IFindManyArgs, OrderBy } from './query-args.interface'

/**
 * Turns the `commons.Query` message into Prisma query arguments.
 *
 * `where` and `orderBy` arrive as JSON-encoded Prisma inputs. They are only
 * checked for shape here: Prisma Client validates the fields and filters, and
 * its validation errors are returned as INVALID_ARGUMENT (see rpc-errors.ts).
 */

export class InvalidQueryError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'InvalidQueryError'
  }
}

const isPlainObject = (value: unknown): value is Record<string, any> => typeof value === 'object' && value !== null && !Array.isArray(value)

function parseJson(argument: string, json?: string): unknown {
  if (isEmpty(json)) return undefined

  try {
    return JSON.parse(json)
  } catch {
    throw new InvalidQueryError(`The ${argument} argument is not valid JSON.`)
  }
}

/**
 * Parses a JSON-encoded Prisma `where` input.
 */
export function toWhere(json?: string): Record<string, any> | undefined {
  const where = parseJson('where', json)

  if (where === undefined) return undefined

  if (!isPlainObject(where)) throw new InvalidQueryError('The where argument must be an object.')

  return where
}

/**
 * Parses a JSON-encoded Prisma `orderBy` input: one `{ field: 'asc' | 'desc' }` object or a list of them.
 */
export function toOrderBy(json?: string): OrderBy[] | undefined {
  const orderBy = parseJson('orderBy', json)

  if (orderBy === undefined) return undefined

  const list = Array.isArray(orderBy) ? orderBy : [orderBy]

  if (!list.every(isPlainObject)) throw new InvalidQueryError('The orderBy argument must be an object or a list of objects.')

  return list
}

/**
 * Builds a Prisma `select` from a list of field names.
 */
export function toSelect(fields?: string[]): Record<string, true> | undefined {
  if (isEmpty(fields)) return undefined

  return Object.fromEntries(fields.map((field) => [field, true]))
}

/**
 * The arguments of a `findMany` call from the `commons.Query` message, leaving out the empty ones.
 */
export function toFindManyArgs(query: IQuery = {}): IFindManyArgs {
  return {
    select: toSelect(query.select),
    where: toWhere(query.where),
    orderBy: toOrderBy(query.orderBy),
    take: query.take,
    before: query.before || undefined,
    after: query.after || undefined
  }
}

/** The most values one `commons.BatchQuery` may carry: as many as the gateway's DataLoaders put in one batch. */
export const MAX_BATCH_SIZE = 100

/**
 * The where input of each `findMany` of a batch, in the order of the values: `where` ANDed with `field` equal to the
 * value. The gateway batches the related records of many parents this way, such as the posts of many authors, with
 * the same query (search, filter, order and page) for each.
 */
export function toBatchWheres(field: string, values: string[] = [], where?: Record<string, any>): Record<string, any>[] {
  if (isEmpty(field)) throw new InvalidQueryError('The field argument is required.')

  if (values.length > MAX_BATCH_SIZE) throw new InvalidQueryError(`A batch takes at most ${MAX_BATCH_SIZE} values.`)

  return values.map((value) => (where ? { AND: [{ [field]: value }, where] } : { [field]: value }))
}

/**
 * Guards `deleteMany`: without a filter it would delete every record.
 */
export function requireWhere<Where extends Record<string, any>>(where: Where | undefined): Where {
  if (isEmpty(where)) throw new InvalidQueryError('A where argument is required.')

  return where
}
