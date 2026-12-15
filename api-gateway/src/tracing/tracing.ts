import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { FastifyOtelInstrumentation } from '@fastify/otel'
import { diag, DiagLogger, DiagLogLevel } from '@opentelemetry/api'
import type { Instrumentation } from '@opentelemetry/instrumentation'
import { DataloaderInstrumentation } from '@opentelemetry/instrumentation-dataloader'
import { GrpcInstrumentation } from '@opentelemetry/instrumentation-grpc'
import { HttpInstrumentation } from '@opentelemetry/instrumentation-http'
import { IORedisInstrumentation } from '@opentelemetry/instrumentation-ioredis'
import { startNodeSdk, StartSdkFromEnvOptions } from '@opentelemetry/sdk-node'
import { ATTR_SERVICE_NAME, ATTR_SERVICE_VERSION } from '@opentelemetry/semantic-conventions'
import pino, { Logger, stdSerializers } from 'pino'

// Nothing here may load a library that is instrumented (gRPC, HTTP, Fastify, Redis, DataLoader) before startTracing
// registers the instrumentations: they patch a module as it is required.
import { HEALTH_METHODS } from '../health/health.constants'
import { Env, loggerOptions, pathOf, SERVICE_NAME, UNLOGGED_PATHS } from '../logging/logger.options'
import { REQUEST_ID_KEY } from '../logging/request-context'

/** The OpenTelemetry environment variables the gateway reads itself; the SDK reads the rest (OTEL_EXPORTER_OTLP_*, ...). */
export const OTEL_ENV = {
  OTEL_LOG_LEVEL: 'OTEL_LOG_LEVEL',
  OTEL_METRICS_EXPORTER: 'OTEL_METRICS_EXPORTER',
  OTEL_LOGS_EXPORTER: 'OTEL_LOGS_EXPORTER'
} as const

/** The level of the SDK's own messages (an exporter that cannot reach the collector, ...), unless OTEL_LOG_LEVEL says otherwise. */
export const DEFAULT_DIAG_LEVEL = DiagLogLevel.WARN

/** The gRPC health checks that the probes and the readiness endpoint make every few seconds. */
const HEALTH_RPCS: string[] = Object.values(HEALTH_METHODS)

/** OTEL_LOG_LEVEL as a DiagLogLevel (NONE, ERROR, WARN, INFO, DEBUG, VERBOSE, ALL), or DEFAULT_DIAG_LEVEL. */
export const diagLogLevel = (env: Env): DiagLogLevel => {
  const level = DiagLogLevel[env[OTEL_ENV.OTEL_LOG_LEVEL]?.trim().toUpperCase() as keyof typeof DiagLogLevel]

  // Names only, as the specification has it: the enum also maps numbers back to names ("3" to "WARN")
  return typeof level === 'number' ? level : DEFAULT_DIAG_LEVEL
}

/** The version in the package.json next to the build (dist/) or the sources (src/). */
export const serviceVersion = (path = join(__dirname, '..', '..', 'package.json')): string | undefined => {
  try {
    return JSON.parse(readFileSync(path, 'utf8')).version
  } catch {
    return undefined
  }
}

/**
 * The SDK's own messages, as JSON lines through a logger configured like the application's. It is made on the first
 * message: most runs have none.
 */
export const diagLogger = (env: Env, create: () => Logger = () => pino(loggerOptions(env)).child({ context: 'OpenTelemetry' })): DiagLogger => {
  let logger: Logger | undefined
  const log =
    (level: 'error' | 'warn' | 'info' | 'debug' | 'trace') =>
    (message: string, ...args: unknown[]) => {
      logger ??= create()
      // Errors (a failed export, ...) with their message and stack, which JSON would drop
      logger[level](args.length ? { args: args.map((arg) => (arg instanceof Error ? stdSerializers.err(arg) : arg)) } : {}, message)
    }

  return { error: log('error'), warn: log('warn'), info: log('info'), debug: log('debug'), verbose: log('trace') }
}

/**
 * What the gateway traces: each HTTP request (its Fastify route and handler as children), each GraphQL operation (see
 * useOperationTracing), each DataLoader batch, each call to a microservice, and each Redis command.
 *
 * Left out: the probes (HTTP and gRPC health checks), which would bury real traffic, and Redis commands or DataLoader
 * batches outside a trace. Redis spans name the command only: keys hold email addresses and client addresses.
 */
export const instrumentations = (): Instrumentation[] => [
  new HttpInstrumentation({
    ignoreIncomingRequestHook: (req) => UNLOGGED_PATHS.includes(pathOf(req.url)),
    // The gateway makes no HTTP calls of its own: anything else is a library's, outside any request
    requireParentforOutgoingSpans: true,
    // The id a client quotes when it reports a problem (see genReqId), to find its trace
    headersToSpanAttributes: { server: { responseHeaders: [REQUEST_ID_KEY] } }
  }),
  new FastifyOtelInstrumentation({
    // Registered with every Fastify instance as it is created, before Nest adds its routes
    registerOnInitialization: true,
    // Given the route's path, or the request's URL with its query string
    ignorePaths: ({ url }) => UNLOGGED_PATHS.includes(pathOf(url)),
    // One span for the route; the hooks (cookies, security headers, ...) and the handler, which is Yoga's alone and
    // spans the whole route, would add nothing but noise
    instrumentHooks: false,
    instrumentHandler: false
  }),
  new GrpcInstrumentation({ ignoreGrpcMethods: HEALTH_RPCS }),
  new IORedisInstrumentation({ requireParentSpan: true, dbStatementSerializer: (command) => command }),
  new DataloaderInstrumentation({ requireParentSpan: true })
]

/**
 * The SDK's options. The OTEL_* environment variables configure the rest, as the specification has it: where spans
 * go (OTEL_EXPORTER_OTLP_ENDPOINT, OTLP over HTTP by default), how many are kept (OTEL_TRACES_SAMPLER and its
 * ARG), and extra resource attributes (OTEL_RESOURCE_ATTRIBUTES, such as the Kubernetes pod). Only traces are exported:
 * logs stay on stdout (with the trace id, see loggerOptions), and metrics are left to the platform, unless
 * OTEL_LOGS_EXPORTER or OTEL_METRICS_EXPORTER asks for them.
 */
export const tracingOptions = (env: Env): StartSdkFromEnvOptions => ({
  logLevel: DiagLogLevel[diagLogLevel(env)],
  resourceAttributes: { [ATTR_SERVICE_NAME]: SERVICE_NAME, [ATTR_SERVICE_VERSION]: serviceVersion() },
  ...(env[OTEL_ENV.OTEL_METRICS_EXPORTER] ? {} : { metricReaders: [] }),
  ...(env[OTEL_ENV.OTEL_LOGS_EXPORTER] ? {} : { logRecordProcessors: [] }),
  instrumentations: instrumentations()
})

let sdk: { shutdown: () => Promise<void> } | undefined

/**
 * Starts OpenTelemetry: must run before the application loads the libraries it instruments (see instrumentation.ts).
 * OTEL_SDK_DISABLED=true turns it off.
 */
export const startTracing = (env: Env = process.env, start: typeof startNodeSdk = startNodeSdk): void => {
  if (sdk) return

  sdk = start(tracingOptions(env))
  // The SDK logs to the console; the gateway logs JSON
  diag.setLogger(diagLogger(env), { logLevel: diagLogLevel(env), suppressOverrideMessage: true })
}

let stopping: Promise<void> | undefined

/**
 * Sends the spans still buffered and stops the SDK, as the application shuts down (see TracingModule). A call made
 * while it is stopping waits for the same flush.
 */
export const shutdownTracing = (): Promise<void> =>
  (stopping ??= (async () => {
    const started = sdk

    sdk = undefined

    try {
      await started?.shutdown()
    } catch (error) {
      diag.error('Failed to shut OpenTelemetry down', error)
    } finally {
      stopping = undefined
    }
  })())
