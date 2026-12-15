import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { diag, DiagLogger, DiagLogLevel } from '@opentelemetry/api'
import type { Instrumentation } from '@opentelemetry/instrumentation'
import { GrpcInstrumentation } from '@opentelemetry/instrumentation-grpc'
import { IORedisInstrumentation } from '@opentelemetry/instrumentation-ioredis'
import { PgInstrumentation } from '@opentelemetry/instrumentation-pg'
import { startNodeSdk, StartSdkFromEnvOptions } from '@opentelemetry/sdk-node'
import { ATTR_SERVICE_NAME, ATTR_SERVICE_VERSION } from '@opentelemetry/semantic-conventions'
import { PrismaInstrumentation } from '@prisma/instrumentation'
import pino, { Logger, stdSerializers } from 'pino'

// Nothing here may load a library that is instrumented (gRPC, Prisma, Postgres, Redis) before startTracing registers the
// instrumentations: they patch a module as it is required.
import { HEALTH_METHODS } from '../health/health.constants'
import { Env, loggerOptions, SERVICE_NAME } from '../logging/logger.options'
import { REQUEST_ID_KEY } from '../logging/request-context'

/** The OpenTelemetry environment variables the service reads itself; the SDK reads the rest (OTEL_EXPORTER_OTLP_*, ...). */
export const OTEL_ENV = {
  OTEL_LOG_LEVEL: 'OTEL_LOG_LEVEL',
  OTEL_METRICS_EXPORTER: 'OTEL_METRICS_EXPORTER',
  OTEL_LOGS_EXPORTER: 'OTEL_LOGS_EXPORTER'
} as const

/** The level of the SDK's own messages (an exporter that cannot reach the collector, ...), unless OTEL_LOG_LEVEL says otherwise. */
export const DEFAULT_DIAG_LEVEL = DiagLogLevel.WARN

/** The gRPC health checks that the probes and the gateway's readiness endpoint make every few seconds. */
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
 * What the service traces: each call it answers, each Prisma query and the SQL it runs, and each command to its read
 * cache. The calls are children of the gateway's (the trace context comes in the call's metadata), so one trace
 * follows a request from the gateway to the database and back.
 *
 * Left out: the health checks, which probes make every few seconds (their query too, see PrismaService), and SQL or
 * Redis commands outside a call (connection pools). Prisma has no such option, but the service queries only in its
 * calls. Redis spans name the command only: keys and values hold records.
 */
export const instrumentations = (): Instrumentation[] => [
  // The gateway's request id, from the call's metadata, to find a trace by the id a client quotes
  new GrpcInstrumentation({ ignoreGrpcMethods: HEALTH_RPCS, metadataToSpanAttributes: { server: { requestMetadata: [REQUEST_ID_KEY] } } }),
  // Each query, as the model and operation the service asked for (prisma:client:operation) and the SQL it ran
  new PrismaInstrumentation(),
  new PgInstrumentation({ requireParentSpan: true }),
  new IORedisInstrumentation({ requireParentSpan: true, dbStatementSerializer: (command) => command })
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
  // The SDK logs to the console; the service logs JSON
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
