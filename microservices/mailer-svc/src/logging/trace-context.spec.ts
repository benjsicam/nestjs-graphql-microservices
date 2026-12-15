import { describe, expect, it } from 'vitest'
import { context, trace, TraceFlags } from '@opentelemetry/api'

import { inMemoryTracing } from '../testing/tracing'
import { currentTraceFields } from './trace-context'

describe('currentTraceFields', () => {
  const { tracer } = inMemoryTracing()

  it('is empty outside a span', () => {
    expect(currentTraceFields()).toEqual({})
  })

  it('gives the trace and span of the code that runs, and whether the trace is sampled', async () => {
    await tracer.startActiveSpan('operation', async (span) => {
      await Promise.resolve()

      expect(currentTraceFields()).toEqual({ trace_id: span.spanContext().traceId, span_id: span.spanContext().spanId, trace_flags: '01' })
      span.end()
    })
  })

  it('says when the trace is not sampled', () => {
    const unsampled = trace.wrapSpanContext({ traceId: 'a'.repeat(32), spanId: 'b'.repeat(16), traceFlags: TraceFlags.NONE })

    context.with(trace.setSpan(context.active(), unsampled), () => {
      expect(currentTraceFields()).toEqual({ trace_id: 'a'.repeat(32), span_id: 'b'.repeat(16), trace_flags: '00' })
    })
  })

  it('is empty in a span that is not valid', () => {
    context.with(trace.setSpan(context.active(), trace.wrapSpanContext({ traceId: '0'.repeat(32), spanId: '0'.repeat(16), traceFlags: TraceFlags.SAMPLED })), () => {
      expect(currentTraceFields()).toEqual({})
    })
  })
})
