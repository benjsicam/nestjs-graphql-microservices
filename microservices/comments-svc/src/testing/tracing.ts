import { context, trace } from '@opentelemetry/api'
import { AsyncLocalStorageContextManager } from '@opentelemetry/context-async-hooks'
import { InMemorySpanExporter, ReadableSpan, SimpleSpanProcessor, TracerProvider } from '@opentelemetry/sdk-trace'

// Spans follow async calls, as they do once the SDK has started
context.setGlobalContextManager(new AsyncLocalStorageContextManager().enable())

/**
 * A tracer whose spans are kept in memory, for a test to read once they end. `global` makes it the tracer that
 * trace.getTracer gives, for code that does not take one (once per test file).
 */
export const inMemoryTracing = ({ global = false } = {}) => {
  const exporter = new InMemorySpanExporter()
  const provider = new TracerProvider({ spanProcessors: [new SimpleSpanProcessor({ exporter })] })

  if (global) trace.setGlobalTracerProvider(provider)

  return { tracer: provider.getTracer('test'), spans: (): ReadableSpan[] => exporter.getFinishedSpans(), reset: () => exporter.reset() }
}
