import { isEmpty } from 'lodash'

import { OrderBy } from './query-args.interface'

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
 * Guards `deleteMany`: without a filter it would delete every record.
 */
export function requireWhere<Where extends Record<string, any>>(where: Where | undefined): Where {
  if (isEmpty(where)) throw new InvalidQueryError('A where argument is required.')

  return where
}
