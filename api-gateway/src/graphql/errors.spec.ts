import { describe, expect, it, vi } from 'vitest'

import { HttpException } from '@nestjs/common'
import { GraphQLError } from 'graphql'
import pino from 'pino'

import { SpanStatusCode } from '@opentelemetry/api'

import { requestContext } from '../logging/request-context'
import { inMemoryTracing } from '../testing/tracing'
import { createMaskError, ifNotFound, isNotFound, maskError, recordOnActiveSpan } from './errors'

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

  it.each([
    [6, 'CONFLICT', 'Record already exists.'],
    [9, 'BAD_USER_INPUT', 'A related record does not exist.'],
    [10, 'CONFLICT', 'Conflicting change. Try again.']
  ])('shows gRPC status %s as %s', (code, extension, details) => {
    const error = maskError(wrap(Object.assign(new Error(`${code} ${details}`), { code, details })), 'Unexpected error.') as GraphQLError

    expect(error.toJSON()).toEqual({ message: details, path: ['field'], extensions: { code: extension } })
  })

  describe('logging', () => {
    const setup = () => {
      const root = pino({ level: 'silent' })
      const error = vi.spyOn(root, 'error')

      return { error, mask: createMaskError(() => root) }
    }

    it('logs the original of a masked error, and gives the client the request id', () => {
      const { error, mask } = setup()
      const original = Object.assign(new Error('14 UNAVAILABLE: No connection established'), { code: 14, details: 'No connection established' })

      const masked = requestContext.run({ requestId: 'req-1' }, () => mask(wrap(original), 'Unexpected error.')) as GraphQLError

      expect(masked.toJSON()).toEqual({ message: 'Unexpected error.', path: ['field'], extensions: { code: 'INTERNAL_SERVER_ERROR', unexpected: true, requestId: 'req-1' } })
      expect(error).toHaveBeenCalledWith({ err: original, graphqlPath: 'field' }, 'GraphQL operation failed')
    })

    it('logs an error thrown outside of a resolver as it is', () => {
      const { error, mask } = setup()
      const original = new Error('boom')

      expect((mask(original, 'Unexpected error.') as GraphQLError).extensions).toEqual({ code: 'INTERNAL_SERVER_ERROR', unexpected: true })
      expect(error).toHaveBeenCalledWith({ err: original, graphqlPath: undefined }, 'GraphQL operation failed')
    })

    it("logs neither the client's errors nor the application's own GraphQL errors", () => {
      const { error, mask } = setup()
      const own = new GraphQLError('Email taken', { extensions: { code: 'BAD_USER_INPUT' } })

      expect(mask(own, 'Unexpected error.')).toBe(own)
      mask(wrap(new HttpException('Unauthorized', 401)), 'Unexpected error.')

      expect(error).not.toHaveBeenCalled()
    })

    it('records a masked error on the span it happened in, and only that one', () => {
      const { mask } = setup()
      const { tracer, spans } = inMemoryTracing()
      const original = new Error('14 UNAVAILABLE')

      tracer.startActiveSpan('masked', (span) => {
        mask(wrap(original), 'Unexpected error.')
        span.end()
      })
      tracer.startActiveSpan('shown', (span) => {
        mask(wrap(new HttpException('Unauthorized', 401)), 'Unexpected error.')
        span.end()
      })

      const [masked, shown] = spans()

      expect(masked.status).toEqual({ code: SpanStatusCode.ERROR, message: '14 UNAVAILABLE' })
      expect(masked.events[0]).toMatchObject({ name: 'exception', attributes: { 'exception.message': '14 UNAVAILABLE', 'exception.type': 'Error' } })
      expect(shown.status.code).toBe(SpanStatusCode.UNSET)
      expect(shown.events).toEqual([])
    })

    it('records what was thrown when it is not an Error, and nothing outside a span', () => {
      const { tracer, spans } = inMemoryTracing()

      expect(() => recordOnActiveSpan('boom')).not.toThrow()
      tracer.startActiveSpan('thrown', (span) => {
        recordOnActiveSpan('boom')
        span.end()
      })

      expect(spans()[0].status).toEqual({ code: SpanStatusCode.ERROR, message: 'boom' })
    })

    it('masks without a logger', () => {
      expect((createMaskError(() => undefined)(new Error('boom'), 'Unexpected error.') as GraphQLError).message).toBe('Unexpected error.')
    })
  })
})

describe('ifNotFound', () => {
  const notFound = Object.assign(new Error('5 NOT_FOUND: Record not found.'), { code: 5, details: 'Record not found.' })
  const unavailable = Object.assign(new Error('14 UNAVAILABLE'), { code: 14 })

  it('tells NOT_FOUND from other errors', () => {
    expect(isNotFound(notFound)).toBe(true)
    expect(isNotFound(unavailable)).toBe(false)
    expect(isNotFound(undefined)).toBe(false)
  })

  it('turns NOT_FOUND into the value, and throws anything else', () => {
    expect(ifNotFound(null)(notFound)).toBeNull()
    expect(() => ifNotFound(null)(unavailable)).toThrow(unavailable)
  })
})
