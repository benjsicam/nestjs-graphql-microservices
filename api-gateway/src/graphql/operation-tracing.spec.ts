import { beforeEach, describe, expect, it } from 'vitest'
import { SpanStatusCode, trace } from '@opentelemetry/api'
import { parse } from 'graphql'
import { createSchema, createYoga, Plugin } from 'graphql-yoga'

import { inMemoryTracing } from '../testing/tracing'
import { DEFAULT_SPAN_NAME, describeOperation, useOperationTracing } from './operation-tracing'

describe('describeOperation', () => {
  it.each([
    ['query PostFeed { posts }', undefined, 'query PostFeed', { 'graphql.operation.type': 'query', 'graphql.operation.name': 'PostFeed' }],
    ['mutation { login }', undefined, 'mutation', { 'graphql.operation.type': 'mutation' }],
    ['query A { a } subscription B { b }', 'B', 'subscription B', { 'graphql.operation.type': 'subscription', 'graphql.operation.name': 'B' }],
    ['query A { a } query B { b }', undefined, DEFAULT_SPAN_NAME, {}]
  ])('names %p (operation %p) %p', (document, operationName, name, attributes) => {
    expect(describeOperation(parse(document), operationName)).toEqual({ name, attributes })
  })
})

describe('useOperationTracing', () => {
  const { tracer, spans, reset } = inMemoryTracing()

  // A resolver's call to a microservice, as the gRPC instrumentation would trace it
  const call = <T>(value: T): Promise<T> =>
    tracer.startActiveSpan('grpc call', async (span) => {
      await Promise.resolve()
      span.end()

      return value
    })

  const schema = createSchema({
    typeDefs: /* GraphQL */ `
      type Query {
        hello: String
        broken: String
      }
      type Mutation {
        bump: Int
      }
      type Subscription {
        ticks: Int
      }
    `,
    resolvers: {
      Query: { hello: () => call('world'), broken: () => Promise.reject(new Error('boom')) },
      Mutation: { bump: () => call(1) },
      Subscription: {
        ticks: {
          subscribe: async function* () {
            yield { ticks: 1 }
          }
        }
      }
    }
  })

  const yoga = (plugins: Plugin[] = []) => createYoga({ schema, plugins: [useOperationTracing(tracer), ...plugins], logging: false, maskedErrors: false })

  const post = (body: Record<string, unknown>, plugins?: Plugin[]) =>
    yoga(plugins).fetch('http://localhost/graphql', { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json' }, body: JSON.stringify(body) })

  beforeEach(() => reset())

  it('wraps an operation in a span named after it, parent of the calls it makes', async () => {
    const response = await post({ query: 'query Greeting { hello }' })

    expect(await response.json()).toEqual({ data: { hello: 'world' } })

    const operation = spans().find(({ name }) => name === 'query Greeting')
    const child = spans().find(({ name }) => name === 'grpc call')

    expect(operation?.attributes).toEqual({ 'graphql.operation.type': 'query', 'graphql.operation.name': 'Greeting' })
    expect(child?.parentSpanContext?.spanId).toBe(operation?.spanContext().spanId)
    expect(child?.spanContext().traceId).toBe(operation?.spanContext().traceId)
  })

  it('names an anonymous operation after its type', async () => {
    await post({ query: 'mutation { bump }' })

    expect(spans().map(({ name }) => name)).toContain('mutation')
  })

  it("leaves a resolver's errors to the response and to maskError", async () => {
    const response = await post({ query: '{ broken }' })

    expect((await response.json()).errors).toHaveLength(1)
    expect(spans().find(({ name }) => name === 'query')?.status.code).toBe(SpanStatusCode.UNSET)
  })

  it('records an error that breaks the execution itself', async () => {
    const explode: Plugin = {
      onExecute: () => {
        throw new Error('plugin failed')
      }
    }

    await post({ query: '{ hello }' }, [explode])

    const [span] = spans()

    expect(span.status).toEqual({ code: SpanStatusCode.ERROR, message: 'plugin failed' })
    expect(span.attributes['error.type']).toBe('Error')
    expect(span.events.map(({ name }) => name)).toEqual(['exception'])
  })

  it('records what a failed execution threw when it is not an Error', async () => {
    await post({ query: '{ hello }' }, [{ onExecute: () => Promise.reject('plugin failed') }])

    expect(spans()[0].status).toEqual({ code: SpanStatusCode.ERROR, message: 'plugin failed' })
  })

  it('describes only the operations it wraps', () => {
    const plugin = useOperationTracing(tracer)

    expect(() => plugin.onExecute?.({ args: { contextValue: {}, document: parse('{ hello }') } } as never)).not.toThrow()
  })

  it('wraps the start of a subscription', async () => {
    const response = await yoga().fetch('http://localhost/graphql', {
      method: 'POST',
      headers: { 'content-type': 'application/json', accept: 'text/event-stream' },
      body: JSON.stringify({ query: 'subscription Ticks { ticks }' })
    })

    expect(await response.text()).toContain('"ticks":1')
    expect(spans().find(({ name }) => name === 'subscription Ticks')?.attributes).toEqual({ 'graphql.operation.type': 'subscription', 'graphql.operation.name': 'Ticks' })
  })

  it('traces with the global tracer by default', () => {
    expect(useOperationTracing()).toHaveProperty('instrumentation')
    expect(trace.getTracer('any')).toBeDefined()
  })
})
