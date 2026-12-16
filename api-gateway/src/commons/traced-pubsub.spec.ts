import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

import { propagation, SpanKind, SpanStatusCode, trace } from '@opentelemetry/api'
import { CompositePropagator, W3CBaggagePropagator, W3CTraceContextPropagator } from '@opentelemetry/core'
import { PubSub } from 'graphql-subscriptions'

import { inMemoryTracing } from '../testing/tracing'
import { TRACE_CONTEXT_KEY, TracedPubSub } from './traced-pubsub'

describe('TracedPubSub', () => {
  const tracing = inMemoryTracing({ global: true })

  beforeAll(() => {
    propagation.setGlobalPropagator(new CompositePropagator({ propagators: [new W3CTraceContextPropagator(), new W3CBaggagePropagator()] }))
  })

  afterEach(() => tracing.reset())

  afterAll(() => {
    propagation.disable()
  })

  const span = (name: string) => tracing.spans().find((finished) => finished.name === name)

  it("carries the mutation's trace to a consumer span of each event a subscription receives, linked to the subscription", async () => {
    const engine = new PubSub()
    const pubSub = new TracedPubSub(engine)
    const published = vi.spyOn(engine, 'publish')
    const events = tracing.tracer.startActiveSpan('subscription', (subscription) => (subscription.end(), pubSub.subscribe<{ id: string }>('postAdded')))
    const received = events.next()

    await tracing.tracer.startActiveSpan('mutation', async (mutation) => {
      await pubSub.publish('postAdded', { id: 'p1' })
      mutation.end()
    })

    // Delivered without the trace context, which only travels with the event
    await expect(received).resolves.toEqual({ done: false, value: { id: 'p1' } })
    expect(published.mock.calls[0][1]).toEqual({ [TRACE_CONTEXT_KEY]: { traceparent: expect.stringMatching(/^00-[0-9a-f]{32}-[0-9a-f]{16}-01$/) }, id: 'p1' })

    const [send, mutation, process, subscription] = ['send postAdded', 'mutation', 'process postAdded', 'subscription'].map(span)

    expect(send).toMatchObject({ kind: SpanKind.PRODUCER, attributes: { 'messaging.system.name': 'redis', 'messaging.destination.name': 'postAdded', 'messaging.operation.type': 'send' } })
    expect(send?.parentSpanContext?.spanId).toBe(mutation?.spanContext().spanId)
    expect(process).toMatchObject({ kind: SpanKind.CONSUMER, attributes: { 'messaging.operation.type': 'process' } })
    expect(process?.spanContext().traceId).toBe(mutation?.spanContext().traceId)
    expect(process?.parentSpanContext?.spanId).toBe(send?.spanContext().spanId)
    expect(process?.links.map((link) => link.context.spanId)).toEqual([subscription?.spanContext().spanId])

    await events.return?.()
  })

  it('marks the span of an event the filter drops, and delivers the next one kept', async () => {
    const pubSub = new TracedPubSub(new PubSub())
    const events = pubSub.subscribe<{ post: string }>('commentAdded', (comment) => comment.post === 'p2')
    const received = events.next()

    await pubSub.publish('commentAdded', { post: 'p1' })
    await pubSub.publish('commentAdded', { post: 'p2' })

    await expect(received).resolves.toEqual({ done: false, value: { post: 'p2' } })

    const processed = tracing.spans().filter((finished) => finished.name === 'process commentAdded')

    expect(processed.map((finished) => finished.attributes['messaging.event.filtered'])).toEqual([true, undefined])

    await events.return?.()
  })

  it('ends the span of an event whose filter fails, with the error, and ends the subscription with it', async () => {
    const pubSub = new TracedPubSub(new PubSub())
    const events = pubSub.subscribe<{ id: string }>('commentAdded', () => {
      throw new Error('filter failed')
    })
    const received = events.next()

    await pubSub.publish('commentAdded', { id: 'c1' })

    await expect(received).rejects.toThrow('filter failed')
    expect(span('process commentAdded')).toMatchObject({ status: { code: SpanStatusCode.ERROR, message: 'filter failed' } })
  })

  it('gives each subscription its own copy of an event', async () => {
    const pubSub = new TracedPubSub(new PubSub())
    const [first, second] = [pubSub.subscribe<{ id: string }>('postAdded'), pubSub.subscribe<{ id: string }>('postAdded')]
    const received = Promise.all([first.next(), second.next()])

    await trace.getTracer('test').startActiveSpan('mutation', async (mutation) => (await pubSub.publish('postAdded', { id: 'p1' }), mutation.end()))

    const [a, b] = await received

    expect(a.value).toEqual({ id: 'p1' })
    expect(b.value).toEqual({ id: 'p1' })
    expect(a.value).not.toBe(b.value)
  })

  it('delivers an event that names no trace in a span of its own', async () => {
    const engine = new PubSub()
    const events = new TracedPubSub(engine).subscribe<{ id: string }>('postAdded')
    const received = events.next()

    await engine.publish('postAdded', { [TRACE_CONTEXT_KEY]: 'not a carrier', id: 'p1' })

    await expect(received).resolves.toEqual({ done: false, value: { id: 'p1' } })
    expect(span('process postAdded')?.parentSpanContext).toBeUndefined()
  })

  it('marks the producer span failed when the event cannot be published, and ends with its subscription', async () => {
    const engine = new PubSub()
    const pubSub = new TracedPubSub(engine)

    vi.spyOn(engine, 'publish').mockRejectedValueOnce(new Error('Connection is closed.'))

    await expect(pubSub.publish('postAdded', { id: 'p1' })).rejects.toThrow('Connection is closed.')
    expect(span('send postAdded')?.status).toEqual({ code: SpanStatusCode.ERROR, message: 'Connection is closed.' })

    const events = pubSub.subscribe('postAdded')

    await expect(events.return?.()).resolves.toEqual({ done: true, value: undefined })
    await expect(events.throw?.(new Error('stop'))).rejects.toThrow('stop')
  })
})
