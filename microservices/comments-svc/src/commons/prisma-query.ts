/**
 * Translates the query format the API gateway sends over gRPC into Prisma arguments.
 *
 * The gateway (and existing GraphQL clients, through `filterBy`) speak the
 * Sequelize operator-alias dialect: `{ name: { _iLike: 'john' }, _or: [...] }`.
 * Keeping that wire format means the gateway and its clients don't change
 * when the services move from Sequelize to Prisma.
 */

export type SortDirection = 'asc' | 'desc'
export type OrderBy = Record<string, SortDirection>

export class QueryTranslationError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'QueryTranslationError'
  }
}

const LOGICAL_OPERATORS: Record<string, string> = {
  _and: 'AND',
  _or: 'OR',
  _not: 'NOT'
}

const DIRECT_OPERATORS: Record<string, string> = {
  _eq: 'equals',
  _is: 'equals',
  _gt: 'gt',
  _gte: 'gte',
  _lt: 'lt',
  _lte: 'lte',
  _in: 'in',
  _notIn: 'notIn',
  _startsWith: 'startsWith',
  _endsWith: 'endsWith',
  _substring: 'contains'
}

const LIKE_OPERATORS: Record<string, { insensitive: boolean; negate: boolean }> = {
  _like: { insensitive: false, negate: false },
  _iLike: { insensitive: true, negate: false },
  _notLike: { insensitive: false, negate: true },
  _notILike: { insensitive: true, negate: true }
}

const isPlainObject = (value: unknown): value is Record<string, any> => typeof value === 'object' && value !== null && !Array.isArray(value) && !(value instanceof Date)

/**
 * Converts a SQL LIKE pattern into a Prisma string filter.
 * `%` is supported at either end of the pattern (contains / startsWith / endsWith);
 * a pattern without `%` is an exact match, as it is in SQL.
 */
export function likeToFilter(pattern: string, insensitive: boolean): Record<string, any> {
  if (typeof pattern !== 'string') throw new QueryTranslationError('LIKE operators expect a string pattern.')

  const leading = pattern.startsWith('%')
  const trailing = pattern.length > 1 && pattern.endsWith('%')
  const inner = pattern.slice(leading ? 1 : 0, trailing ? -1 : undefined)

  if (inner.includes('%')) throw new QueryTranslationError(`Unsupported LIKE pattern: ${pattern}`)

  let operator = 'equals'

  if (leading && trailing) operator = 'contains'
  else if (leading) operator = 'endsWith'
  else if (trailing) operator = 'startsWith'

  const filter: Record<string, any> = { [operator]: inner }

  if (insensitive) filter.mode = 'insensitive'

  return filter
}

function translateFieldFilter(value: unknown): unknown {
  if (Array.isArray(value)) return { in: value }

  if (!isPlainObject(value)) return value

  const filter: Record<string, any> = {}
  const negations: Record<string, any>[] = []

  for (const [key, operand] of Object.entries(value)) {
    if (key in DIRECT_OPERATORS) {
      filter[DIRECT_OPERATORS[key]] = operand
    } else if (key === '_ne' || key === '_not') {
      filter.not = isPlainObject(operand) ? translateFieldFilter(operand) : operand
    } else if (key in LIKE_OPERATORS) {
      const { insensitive, negate } = LIKE_OPERATORS[key]
      const like = likeToFilter(operand, insensitive)

      if (negate) negations.push(like)
      else Object.assign(filter, like)
    } else if (key === '_between' || key === '_notBetween') {
      if (!Array.isArray(operand) || operand.length !== 2) throw new QueryTranslationError(`${key} expects a [from, to] pair.`)

      const range = { gte: operand[0], lte: operand[1] }

      if (key === '_between') Object.assign(filter, range)
      else negations.push(range)
    } else {
      throw new QueryTranslationError(`Unsupported operator: ${key}`)
    }
  }

  if (negations.length === 1 && filter.not === undefined) {
    filter.not = negations[0]
  } else if (negations.length > 0) {
    // Several negated conditions on one field: wrap them in a field-level AND.
    const conditions = negations.map((not) => ({ not }))

    return { __and: Object.keys(filter).length > 0 ? [filter, ...conditions] : conditions }
  }

  return filter
}

/**
 * Translates a Sequelize-style where object into a Prisma `where` input.
 */
export function toPrismaWhere(where: unknown): Record<string, any> | undefined {
  if (where === undefined || where === null) return undefined

  if (!isPlainObject(where)) throw new QueryTranslationError('The where clause must be an object.')

  const result: Record<string, any> = {}
  const and: Record<string, any>[] = []

  for (const [key, value] of Object.entries(where)) {
    if (key in LOGICAL_OPERATORS) {
      const operator = LOGICAL_OPERATORS[key]
      const clauses = (Array.isArray(value) ? value : [value]).map((clause) => toPrismaWhere(clause))

      result[operator] = operator === 'NOT' && clauses.length === 1 ? clauses[0] : clauses
    } else if (key.startsWith('_')) {
      throw new QueryTranslationError(`Unsupported operator: ${key}`)
    } else {
      const filter = translateFieldFilter(value)

      if (isPlainObject(filter) && '__and' in filter) {
        and.push(...filter.__and.map((condition: Record<string, any>) => ({ [key]: condition })))
      } else {
        result[key] = filter
      }
    }
  }

  if (and.length > 0) result.AND = [...(result.AND || []), ...and]

  return result
}

/**
 * Translates a list of selected attributes into a Prisma `select`.
 */
export function toPrismaSelect(attributes?: string[]): Record<string, true> | undefined {
  if (!attributes || attributes.length === 0) return undefined

  return Object.fromEntries(attributes.map((attribute) => [attribute, true]))
}

/**
 * Translates `[['createdAt', 'DESC']]` into `[{ createdAt: 'desc' }]`.
 */
export function toPrismaOrderBy(order?: string[][]): OrderBy[] {
  if (!order) return []

  return order.map(([field, direction = 'ASC']) => {
    const normalized = String(direction).toLowerCase()

    if (normalized !== 'asc' && normalized !== 'desc') throw new QueryTranslationError(`Unsupported sort direction: ${direction}`)

    return { [field]: normalized as SortDirection }
  })
}
