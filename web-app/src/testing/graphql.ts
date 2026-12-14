import { vi } from 'vitest'

import { ERROR_CODES, type ErrorCode } from '../graphql/errors'

export type Result = { data?: unknown; errors?: unknown[] }
type Handler = (variables: Record<string, any>) => Result | Promise<Result>

export interface Call {
  operationName: string
  variables: Record<string, any>
}

export const ok = (data: unknown): Result => ({ data })

export const failure = (code: ErrorCode, message: string = code): Result => ({ data: null, errors: [{ message, extensions: { code } }] })

const operationName = (query: string): string => /(?:query|mutation)\s+(\w+)/.exec(query)?.[1] ?? ''

/**
 * Answers the app's GraphQL requests (fetch) with the handler of each operation, by name. No one is signed in unless
 * Me is handled. The handlers can be changed during a test; the calls are recorded.
 */
export const mockGraphQL = (initialHandlers: Record<string, Handler> = {}) => {
  const handlers: Record<string, Handler> = {
    Me: () => failure(ERROR_CODES.UNAUTHENTICATED, 'Unauthorized'),
    RefreshToken: () => failure(ERROR_CODES.UNAUTHENTICATED, 'Unauthorized'),
    ...initialHandlers
  }
  const calls: Call[] = []

  const fetchMock = vi.fn(async (_url: string, init: RequestInit) => {
    const { query, variables = {} } = JSON.parse(init.body as string)
    const name = operationName(query)
    const handler = handlers[name]

    calls.push({ operationName: name, variables })

    if (!handler) throw new Error(`No GraphQL mock for ${name}`)

    return new Response(JSON.stringify(await handler(variables)), { headers: { 'content-type': 'application/json' } })
  })

  vi.stubGlobal('fetch', fetchMock)

  return {
    handlers,
    calls,
    /** The variables of the calls of an operation */
    callsOf: (name: string) => calls.filter((call) => call.operationName === name).map(({ variables }) => variables)
  }
}
