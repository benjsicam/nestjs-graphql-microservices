import type { GraphQLFormattedError } from 'graphql'

/** The `extensions.code` of the errors the gateway answers with (see api-gateway/src/graphql/errors.ts). */
export const ERROR_CODES = {
  BAD_REQUEST: 'BAD_REQUEST',
  BAD_USER_INPUT: 'BAD_USER_INPUT',
  CONFLICT: 'CONFLICT',
  FORBIDDEN: 'FORBIDDEN',
  NOT_FOUND: 'NOT_FOUND',
  TOO_MANY_REQUESTS: 'TOO_MANY_REQUESTS',
  UNAUTHENTICATED: 'UNAUTHENTICATED'
} as const

export type ErrorCode = (typeof ERROR_CODES)[keyof typeof ERROR_CODES]

/** What the web app says when the gateway's own message would not help the user. */
export const ERROR_MESSAGES = {
  NETWORK: 'Unable to reach the server. Check your connection and try again.',
  UNEXPECTED: 'Something went wrong on our side. Try again in a moment.',
  UNEXPECTED_WITH_ID: (requestId: string): string => `Something went wrong on our side. Try again in a moment, or quote request ${requestId} when you report it.`
} as const

/** A failed GraphQL request: the errors the gateway answered with, or one that stands for a network failure. */
export class GraphQLRequestError extends Error {
  constructor(
    readonly errors: readonly GraphQLFormattedError[],
    readonly status?: number
  ) {
    super(errors[0]?.message ?? ERROR_MESSAGES.UNEXPECTED)
    this.name = GraphQLRequestError.name
  }

  /** The code of the first error, if the gateway gave one. */
  get code(): string | undefined {
    return this.errors[0]?.extensions?.code as string | undefined
  }
}

export const hasErrorCode = (error: unknown, code: ErrorCode): boolean => error instanceof GraphQLRequestError && error.code === code

export const isUnauthenticated = (error: unknown): boolean => hasErrorCode(error, ERROR_CODES.UNAUTHENTICATED)

/** The codes whose messages are written for the user, and shown as they are. Other errors get a message of ours. */
const USER_FACING_CODES = new Set<string>([ERROR_CODES.BAD_USER_INPUT, ERROR_CODES.CONFLICT, ERROR_CODES.FORBIDDEN, ERROR_CODES.NOT_FOUND, ERROR_CODES.TOO_MANY_REQUESTS])

/** The sentence to show the user for an error. */
export const errorMessage = (error: unknown): string => {
  if (!(error instanceof GraphQLRequestError)) return ERROR_MESSAGES.NETWORK

  if (error.code && USER_FACING_CODES.has(error.code)) return error.message

  const requestId = error.errors[0]?.extensions?.requestId

  return typeof requestId === 'string' ? ERROR_MESSAGES.UNEXPECTED_WITH_ID(requestId) : ERROR_MESSAGES.UNEXPECTED
}
