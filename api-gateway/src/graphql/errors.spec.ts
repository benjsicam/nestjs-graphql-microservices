import { describe, expect, it } from 'vitest'

import { HttpException } from '@nestjs/common'
import { GraphQLError } from 'graphql'

import { maskError } from './errors'

describe('maskError', () => {
  const wrap = (originalError: Error) => new GraphQLError(originalError.message, { path: ['field'], originalError })

  it('shows a client error of Nest with a generic code when its status has none of its own', () => {
    const error = maskError(wrap(new HttpException('Too Many Requests', 429)), 'Unexpected error.') as GraphQLError

    expect(error.toJSON()).toEqual({ message: 'Too Many Requests', path: ['field'], extensions: { code: 'BAD_REQUEST' } })
  })

  it.each([
    ['an error that is not a GraphQL error', new Error('boom')],
    ['a server error of Nest', new HttpException('Bad Gateway', 502)],
    ['a gRPC status that is not a client error', Object.assign(new Error('13 INTERNAL: boom'), { code: 13, details: 'boom' })],
    ['a gRPC client error without a message', Object.assign(new Error('5 NOT_FOUND'), { code: 5, details: '' })]
  ])('masks %s', (_, original) => {
    expect((maskError(original.message === 'boom' ? original : wrap(original), 'Unexpected error.') as GraphQLError).message).toBe('Unexpected error.')
  })

  it('shows the message of a permission error of a microservice', () => {
    const error = maskError(wrap(Object.assign(new Error('7 PERMISSION_DENIED: nope'), { code: 7, details: 'You are not allowed to modify this post.' })), 'Unexpected error.') as GraphQLError

    expect(error.toJSON()).toEqual({ message: 'You are not allowed to modify this post.', path: ['field'], extensions: { code: 'FORBIDDEN' } })
  })
})
