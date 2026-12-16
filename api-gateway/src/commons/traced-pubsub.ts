import { context, propagation, ROOT_CONTEXT, SpanKind, SpanStatusCode, trace, type Attributes, type Link } from '@opentelemetry/api'
import { PubSubEngine } from 'graphql-subscriptions'

/** The name of the tracer of the subscription events, beside the operations' (graphql/operation-tracing.ts). */
export const TRACER_NAME = 'api-gateway.pubsub'

/**
 * The member of an event's JSON object that carries the trace context of its publisher (W3C traceparent, tracestate
 * and baggage), named as in the other implementations of the blog. Subscribers get the event without it.
 */
export const TRACE_CONTEXT_KEY = '_traceContext'

const messagingAttributes = (topic: string, operation: 'send' | 'process'): Attributes => ({
  'messaging.system.name': 'redis',
  'messaging.destination.name': topic,
  'messaging.operation.type': operation
})

const tracer = () => trace.getTracer(TRACER_NAME)

/**
 * Subscription events between gateway replicas, over a PubSubEngine (RedisPubSub, or the in-memory PubSub in tests),
 * with the trace context of the mutation that published each one: publishing is a producer span, and each event a
 * subscription receives is a consumer span of the mutation's trace, linked to the subscription's own trace. The trace
 * shows who got the event, on which replica, and when. An event the subscription's filter drops is marked so.
 */
export class TracedPubSub {
  constructor(readonly engine: PubSubEngine) {}

  /** Publishes an event to a topic, in a producer span. */
  async publish(topic: string, event: object): Promise<void> {
    await tracer().startActiveSpan(`send ${topic}`, { kind: SpanKind.PRODUCER, attributes: messagingAttributes(topic, 'send') }, async (span) => {
      try {
        const traceContext: Record<string, string> = {}

        propagation.inject(context.active(), traceContext)

        await this.engine.publish(topic, Object.keys(traceContext).length > 0 ? { [TRACE_CONTEXT_KEY]: traceContext, ...event } : event)
      } catch (error) {
        span.recordException(error as Error)
        span.setStatus({ code: SpanStatusCode.ERROR, message: (error as Error).message })
        throw error
      } finally {
        span.end()
      }
    })
  }

  /** The events of a topic, from now on, that keep keeps; until the subscription ends. */
  subscribe<T extends object>(topic: string, keep: (event: T) => boolean = () => true): AsyncIterableIterator<T> {
    const events = this.engine.asyncIterableIterator<T & { [TRACE_CONTEXT_KEY]?: unknown }>(topic)
    const subscription = trace.getSpanContext(context.active())
    const links: Link[] = subscription && trace.isSpanContextValid(subscription) ? [{ context: subscription }] : []

    const next = async (): Promise<IteratorResult<T>> => {
      for (;;) {
        const result = await events.next()

        if (result.done) return result

        // A copy without the trace context: every subscription of the replica gets the same object
        const { [TRACE_CONTEXT_KEY]: traceContext, ...event } = result.value
        // The span's parent is the publisher's span, or none when the event does not name one: never the subscription's
        const publisher = typeof traceContext === 'object' && traceContext !== null ? propagation.extract(ROOT_CONTEXT, traceContext) : ROOT_CONTEXT
        const span = tracer().startSpan(`process ${topic}`, { kind: SpanKind.CONSUMER, attributes: messagingAttributes(topic, 'process'), links }, publisher)
        let kept: boolean

        try {
          kept = keep(event as T)

          if (!kept) span.setAttribute('messaging.event.filtered', true)
        } catch (error) {
          // The subscription ends with the error: its span says why, instead of staying open
          span.recordException(error as Error)
          span.setStatus({ code: SpanStatusCode.ERROR, message: (error as Error).message })
          throw error
        } finally {
          span.end()
        }

        if (kept) return { done: false, value: event as T }
      }
    }

    return {
      next,
      return: async () => (await events.return?.()) ?? { done: true, value: undefined },
      throw: async (error?: unknown) => (await events.throw?.(error)) ?? { done: true, value: undefined },
      [Symbol.asyncIterator]() {
        return this
      }
    }
  }
}
