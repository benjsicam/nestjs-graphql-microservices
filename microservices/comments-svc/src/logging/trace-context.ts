import { isSpanContextValid, trace, TraceFlags } from '@opentelemetry/api'

/** The fields that tie a log line to its trace, named as OpenTelemetry's log data model names them. */
export interface TraceFields {
  trace_id?: string
  span_id?: string
  trace_flags?: string
}

/**
 * The trace and span of the code that is logging, if it runs in one (see tracing.ts), so that a log line leads to its
 * trace and a trace to its log lines. trace_flags is "01" when the trace is sampled, and so exported.
 */
export const currentTraceFields = (): TraceFields => {
  const spanContext = trace.getActiveSpan()?.spanContext()

  if (!spanContext || !isSpanContextValid(spanContext)) return {}

  return { trace_id: spanContext.traceId, span_id: spanContext.spanId, trace_flags: `0${spanContext.traceFlags & TraceFlags.SAMPLED}` }
}
