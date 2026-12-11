import { isEmpty } from 'lodash'

import { QueryTranslationError } from './prisma-query'

/**
 * Parses the JSON `where` string sent by the gateway.
 */
export function parseWhere(where?: string): Record<string, any> | undefined {
  if (isEmpty(where)) return undefined

  try {
    return JSON.parse(where)
  } catch {
    throw new QueryTranslationError('The where clause is not valid JSON.')
  }
}
