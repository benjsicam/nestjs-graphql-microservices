import { join } from 'node:path'
import { Writable } from 'node:stream'

import { afterEach, describe, expect, it, vi } from 'vitest'
import { diag, DiagLogLevel } from '@opentelemetry/api'
import pino from 'pino'

import { DEFAULT_DIAG_LEVEL, diagLogger, diagLogLevel, instrumentations, serviceVersion, shutdownTracing, startTracing, tracingOptions } from './tracing'
import { TracingShutdown } from './tracing.module'

const instrumentation = (name: string) => {
  const found = instrumentations().find((candidate) => candidate.instrumentationName === name)

  if (!found) throw new Error(`No ${name}`)

  return found.getConfig() as Record<string, any>
}

describe('tracing', () => {
  afterEach(async () => {
    await shutdownTracing()
    vi.restoreAllMocks()
    diag.disable()
  })

  it.each([
    [undefined, DEFAULT_DIAG_LEVEL],
    ['debug', DiagLogLevel.DEBUG],
    [' Error ', DiagLogLevel.ERROR],
    ['none', DiagLogLevel.NONE],
    ['loud', DEFAULT_DIAG_LEVEL],
    ['3', DEFAULT_DIAG_LEVEL]
  ])('reads OTEL_LOG_LEVEL %p as %s', (OTEL_LOG_LEVEL, level) => {
    expect(diagLogLevel({ OTEL_LOG_LEVEL })).toBe(level)
  })

  it("reads the service's version from its package.json", () => {
    expect(serviceVersion()).toMatch(/^\d+\.\d+\.\d+/)
    expect(serviceVersion(join(__dirname, 'missing.json'))).toBeUndefined()
  })

  it("writes the SDK's messages as JSON lines, making the logger on the first one", () => {
    const lines: Record<string, any>[] = []
    const stream = new Writable({
      write(chunk, _encoding, done) {
        lines.push(JSON.parse(chunk.toString()))
        done()
      }
    })
    const create = vi.fn(() => pino({ level: 'trace', formatters: { level: (label) => ({ level: label }) } }, stream))
    const logger = diagLogger({}, create)

    expect(create).not.toHaveBeenCalled()

    logger.error('Export failed', new Error('ECONNREFUSED'))
    logger.warn('Slow', 'exporter')
    logger.info('Started')
    logger.debug('Detail')
    logger.verbose('More detail')

    expect(create).toHaveBeenCalledTimes(1)
    expect(lines.map(({ level, msg }) => [level, msg])).toEqual([
      ['error', 'Export failed'],
      ['warn', 'Slow'],
      ['info', 'Started'],
      ['debug', 'Detail'],
      ['trace', 'More detail']
    ])
    expect(lines[0].args).toEqual([expect.objectContaining({ type: 'Error', message: 'ECONNREFUSED', stack: expect.any(String) })])
    expect(lines[1].args).toEqual(['exporter'])
    expect(lines[2]).not.toHaveProperty('args')
  })

  it("makes a logger like the application's by default", () => {
    const write = vi.spyOn(process.stdout, 'write').mockReturnValue(true)

    diagLogger({ LOG_FORMAT: 'json' }).warn('Careful')

    expect(JSON.parse(String(write.mock.calls.at(-1)?.[0]))).toMatchObject({ level: 'warn', service: 'comments-svc', context: 'OpenTelemetry', msg: 'Careful' })
  })

  it('names the service and exports traces only, unless the environment asks for metrics or logs', () => {
    const options = tracingOptions({}) as Record<string, any>

    expect(options.resourceAttributes).toEqual({ 'service.name': 'comments-svc', 'service.version': serviceVersion() })
    expect(options).toMatchObject({ logLevel: 'WARN', metricReaders: [], logRecordProcessors: [] })
    expect(tracingOptions({ OTEL_METRICS_EXPORTER: 'otlp', OTEL_LOGS_EXPORTER: 'otlp' })).not.toHaveProperty('metricReaders')
    expect(tracingOptions({ OTEL_METRICS_EXPORTER: 'otlp', OTEL_LOGS_EXPORTER: 'otlp' })).not.toHaveProperty('logRecordProcessors')
  })

  it('traces gRPC, Prisma, Postgres and Redis', () => {
    expect(instrumentations().map(({ instrumentationName }) => instrumentationName)).toEqual(['@opentelemetry/instrumentation-grpc', '@prisma/instrumentation', '@opentelemetry/instrumentation-pg', '@opentelemetry/instrumentation-ioredis'])
  })

  it('leaves the health checks out, and tags calls with the request id', () => {
    const grpc = instrumentation('@opentelemetry/instrumentation-grpc')

    expect(grpc.ignoreGrpcMethods).toEqual(['Check', 'Watch'])
    expect(grpc.metadataToSpanAttributes).toEqual({ server: { requestMetadata: ['x-request-id'] } })
  })

  it('traces queries and Redis commands within a call only, and Redis commands by name', () => {
    expect(instrumentation('@opentelemetry/instrumentation-pg').requireParentSpan).toBe(true)
    expect(instrumentation('@opentelemetry/instrumentation-ioredis')).toMatchObject({ requireParentSpan: true })
    expect(instrumentation('@opentelemetry/instrumentation-ioredis').dbStatementSerializer('set', ['user:1', '{"email":"someone@example.com"}'])).toBe('set')
  })

  it('starts the SDK once, and logs its messages as JSON', async () => {
    const shutdown = vi.fn().mockResolvedValue(undefined)
    const start = vi.fn().mockReturnValue({ shutdown })
    const setLogger = vi.spyOn(diag, 'setLogger')

    startTracing({ OTEL_LOG_LEVEL: 'info' }, start)
    startTracing({}, start)

    expect(start).toHaveBeenCalledTimes(1)
    expect(start.mock.calls[0][0]).toMatchObject({ logLevel: 'INFO' })
    expect(setLogger).toHaveBeenCalledWith(expect.any(Object), { logLevel: DiagLogLevel.INFO, suppressOverrideMessage: true })

    await new TracingShutdown().onApplicationShutdown()
    await shutdownTracing()

    expect(shutdown).toHaveBeenCalledTimes(1)
  })

  it('carries on shutting down when the last spans cannot be sent', async () => {
    const error = vi.spyOn(diag, 'error').mockReturnValue(undefined)

    startTracing({}, vi.fn().mockReturnValue({ shutdown: vi.fn().mockRejectedValue(new Error('unreachable')) }))

    await expect(shutdownTracing()).resolves.toBeUndefined()
    expect(error).toHaveBeenCalledWith('Failed to shut OpenTelemetry down', expect.any(Error))
  })

  it('lets a second shutdown wait for the first to send the spans', async () => {
    let flushed = false
    const shutdown = vi.fn(async () => {
      await new Promise((resolve) => setTimeout(resolve, 10))
      flushed = true
    })

    startTracing({}, vi.fn().mockReturnValue({ shutdown }))

    const first = shutdownTracing()

    await shutdownTracing()

    expect(flushed).toBe(true)
    expect(shutdown).toHaveBeenCalledTimes(1)
    await first
  })

  it('does nothing on shutdown when it never started', async () => {
    await expect(shutdownTracing()).resolves.toBeUndefined()
  })
})
