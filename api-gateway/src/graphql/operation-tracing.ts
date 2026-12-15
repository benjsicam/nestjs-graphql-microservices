import { Span, SpanStatusCode, trace, Tracer } from '@opentelemetry/api'
import { ATTR_ERROR_TYPE } from '@opentelemetry/semantic-conventions'
import { DocumentNode, getOperationAST } from 'graphql'
import { Plugin } from 'graphql-yoga'

/** The name the gateway's GraphQL spans are created under (their instrumentation scope). */
export const TRACER_NAME = 'api-gateway.graphql'

/**
 * The attributes of a GraphQL operation span, from OpenTelemetry's semantic conventions (still in development there,
 * so copied here rather than imported, as the conventions package advises). The document itself is left out: its
 * arguments can hold personal data.
 */
export const ATTR_GRAPHQL_OPERATION_NAME = 'graphql.operation.name'
export const ATTR_GRAPHQL_OPERATION_TYPE = 'graphql.operation.type'

/** The span's name until the operation is known, as the conventions name it. */
export const DEFAULT_SPAN_NAME = 'GraphQL Operation'

/** "query PostFeed", "mutation", ...: the conventions' span name for an operation of the document. */
export const describeOperation = (document: DocumentNode, operationName?: string | null): { name: string; attributes: Record<string, string> } => {
  const operation = getOperationAST(document, operationName)

  if (!operation) return { name: DEFAULT_SPAN_NAME, attributes: {} }

  const name = operation.name?.value

  return {
    name: name ? `${operation.operation} ${name}` : operation.operation,
    attributes: { [ATTR_GRAPHQL_OPERATION_TYPE]: operation.operation, ...(name ? { [ATTR_GRAPHQL_OPERATION_NAME]: name } : {}) }
  }
}

/** Ends the span once `wrapped` is done, recording what it threw. */
const endWhenDone = <T>(span: Span, wrapped: () => T): T => {
  const fail = (error: unknown): never => {
    const exception = error instanceof Error ? error : new Error(String(error))

    span.recordException(exception)
    span.setStatus({ code: SpanStatusCode.ERROR, message: exception.message })
    span.setAttribute(ATTR_ERROR_TYPE, exception.name)
    span.end()

    throw error
  }

  try {
    const result = wrapped()

    if (result instanceof Promise) {
      return result.then((value) => {
        span.end()

        return value
      }, fail) as T
    }

    span.end()

    return result
  } catch (error) {
    return fail(error)
  }
}

/**
 * A span for each GraphQL operation (query, mutation, or the start of a subscription), named after it, over HTTP and
 * WebSocket alike. The calls its resolvers make to the microservices and to Redis are its children, which shows what
 * one operation costs and where its time goes.
 *
 * Unexpected errors are recorded on the span they happen in, where they are logged (see maskError); the client's
 * mistakes (bad input, a missing record) are part of the response, not errors of the trace.
 */
export const useOperationTracing = (tracer: Tracer = trace.getTracer(TRACER_NAME)): Plugin => {
  const spans = new WeakMap<object, Span>()
  const instrument = (context: object, wrapped: () => unknown) =>
    tracer.startActiveSpan(DEFAULT_SPAN_NAME, (span) => {
      spans.set(context, span)

      return endWhenDone(span, wrapped)
    }) as void

  const describe = ({ args }: { args: { contextValue: unknown; document: DocumentNode; operationName?: string | null } }) => {
    const span = spans.get(args.contextValue as object)

    if (!span) return

    const { name, attributes } = describeOperation(args.document, args.operationName)

    span.updateName(name)
    span.setAttributes(attributes)
  }

  return {
    instrumentation: {
      execute: ({ context }, wrapped) => instrument(context, wrapped),
      subscribe: ({ context }, wrapped) => instrument(context, wrapped)
    },
    onExecute: describe,
    onSubscribe: describe
  }
}
