import { describe, expect, it } from 'vitest'

import { ERROR_CODES, ERROR_MESSAGES, GraphQLRequestError, errorMessage, hasErrorCode, isUnauthenticated } from './errors'

const error = (code?: string, message = 'Gateway message', extensions: Record<string, unknown> = {}) => new GraphQLRequestError([{ message, extensions: { ...(code && { code }), ...extensions } }])

describe('GraphQL errors', () => {
  it('takes the message and code of the first error', () => {
    const failure = error(ERROR_CODES.NOT_FOUND, 'Record not found.')

    expect(failure.message).toBe('Record not found.')
    expect(failure.code).toBe(ERROR_CODES.NOT_FOUND)
    expect(failure.name).toBe('GraphQLRequestError')
  })

  it('stands for a network failure when there are no errors', () => {
    const failure = new GraphQLRequestError([])

    expect(failure.message).toBe(ERROR_MESSAGES.UNEXPECTED)
    expect(failure.code).toBeUndefined()
  })

  it('tells codes apart', () => {
    expect(hasErrorCode(error(ERROR_CODES.CONFLICT), ERROR_CODES.CONFLICT)).toBe(true)
    expect(hasErrorCode(new Error('other'), ERROR_CODES.CONFLICT)).toBe(false)
    expect(isUnauthenticated(error(ERROR_CODES.UNAUTHENTICATED))).toBe(true)
    expect(isUnauthenticated(error(ERROR_CODES.FORBIDDEN))).toBe(false)
  })

  describe('errorMessage', () => {
    it.each([ERROR_CODES.BAD_USER_INPUT, ERROR_CODES.CONFLICT, ERROR_CODES.FORBIDDEN, ERROR_CODES.NOT_FOUND, ERROR_CODES.TOO_MANY_REQUESTS])('shows the message of %s as it is', (code) => {
      expect(errorMessage(error(code, 'Email taken'))).toBe('Email taken')
    })

    it('quotes the request id of an unexpected error', () => {
      expect(errorMessage(error(undefined, 'Unexpected error.', { requestId: 'req-1' }))).toBe(ERROR_MESSAGES.UNEXPECTED_WITH_ID('req-1'))
    })

    it('replaces other messages', () => {
      expect(errorMessage(error(ERROR_CODES.UNAUTHENTICATED, 'Unauthorized'))).toBe(ERROR_MESSAGES.UNEXPECTED)
    })

    it('blames the network for anything else', () => {
      expect(errorMessage(new TypeError('Failed to fetch'))).toBe(ERROR_MESSAGES.NETWORK)
    })
  })
})
