import { Writable } from 'node:stream'

import { describe, expect, it } from 'vitest'
import pino from 'pino'

import { httpLoggerOptions, isPretty, logLevel, loggerOptions, SERVICE_NAME } from './logger.options'
import { requestContext } from './request-context'
import { inMemoryTracing } from '../testing/tracing'

const capture = (env: Record<string, string | undefined> = {}) => {
  const lines: Record<string, any>[] = []
  const raw: string[] = []
  const stream = new Writable({
    write(chunk, _encoding, done) {
      raw.push(chunk.toString())
      lines.push(JSON.parse(chunk.toString()))
      done()
    }
  })

  return { logger: pino(loggerOptions(env), stream), lines, raw }
}

describe('loggerOptions', () => {
  it.each([
    [undefined, 'info'],
    ['debug', 'debug'],
    [' WARN ', 'warn'],
    ['silent', 'silent'],
    ['verbose', 'info']
  ])('reads LOG_LEVEL %p as %s', (LOG_LEVEL, level) => {
    expect(logLevel({ LOG_LEVEL })).toBe(level)
  })

  it.each([
    [{}, false],
    [{ NODE_ENV: 'production' }, false],
    [{ NODE_ENV: 'development' }, true],
    [{ NODE_ENV: 'development', LOG_FORMAT: 'json' }, false],
    [{ NODE_ENV: 'production', LOG_FORMAT: 'pretty' }, true]
  ])('pretty-prints for %o: %s', (env, pretty) => {
    expect(isPretty(env)).toBe(pretty)
  })

  it('pretty-prints through pino-pretty', () => {
    expect(loggerOptions({ NODE_ENV: 'development' })).toMatchObject({ transport: { target: 'pino-pretty' } })
    expect(loggerOptions({ NODE_ENV: 'development' }).formatters).toBeUndefined()
  })

  it('writes JSON lines with the level as a word, an ISO time and the service', () => {
    const { logger, lines } = capture()

    logger.info('hello')

    expect(lines[0]).toMatchObject({ level: 'info', service: SERVICE_NAME, msg: 'hello' })
    expect(new Date(lines[0].time).toISOString()).toBe(lines[0].time)
    expect(lines[0]).not.toHaveProperty('requestId')
  })

  it('adds the id of the request being handled', () => {
    const { logger, lines } = capture()

    requestContext.run({ requestId: 'req-1' }, () => logger.info('hello'))

    expect(lines[0].requestId).toBe('req-1')
  })

  it('leaves the request id to a logger bound to the request', () => {
    const { logger, raw } = capture()

    requestContext.run({ requestId: 'req-1' }, () => logger.child({ requestId: 'req-1' }).info('hello'))

    expect(raw[0].match(/"requestId"/g)).toHaveLength(1)
  })

  it('adds the trace and span it is logged in', () => {
    const { logger, lines } = capture()
    const { tracer } = inMemoryTracing()

    logger.info('outside')
    tracer.startActiveSpan('operation', (span) => {
      logger.info('inside')
      span.end()

      expect(lines[1]).toMatchObject({ trace_id: span.spanContext().traceId, span_id: span.spanContext().spanId, trace_flags: '01' })
    })
    expect(lines[0]).not.toHaveProperty('trace_id')
  })

  it('redacts passwords and tokens', () => {
    const { logger, lines } = capture()

    logger.info({ password: 'a', data: { password: 'b', currentPassword: 'c', newPassword: 'd', confirmPassword: 'e', refreshToken: 'f' }, req: { headers: { cookie: 'g' } } })

    expect(JSON.stringify(lines[0])).not.toMatch(/"[a-g]"/)
    expect(lines[0].data.password).toBe('[Redacted]')
  })

  it('logs nothing below its level', () => {
    const { logger, lines } = capture({ LOG_LEVEL: 'warn' })

    logger.info('hidden')
    logger.warn('shown')

    expect(lines.map(({ msg }) => msg)).toEqual(['shown'])
  })
})

describe('httpLoggerOptions', () => {
  const options = httpLoggerOptions({})

  it('binds the request id to the logs of a request, and calls it requestId', () => {
    expect(options).toMatchObject({ quietReqLogger: true, customAttributeKeys: { reqId: 'requestId', responseTime: 'durationMs' } })
  })

  it('does not log the probes', () => {
    const { ignore } = options.autoLogging as { ignore: (req: any) => boolean }

    expect(ignore({ originalUrl: '/healthz', url: '/' })).toBe(true)
    expect(ignore({ originalUrl: '/readyz?full=1', url: '/?full=1' })).toBe(true)
    expect(ignore({ url: '/healthz' })).toBe(true)
    expect(ignore({ originalUrl: '/', url: '/' })).toBe(false)
    expect(ignore({})).toBe(false)
  })

  it.each([
    [200, undefined, 'info'],
    [404, undefined, 'warn'],
    [503, undefined, 'error'],
    [200, new Error('aborted'), 'error']
  ])('logs a %s response (error: %p) at %s', (statusCode, error, level) => {
    expect(options.customLogLevel?.({} as any, { statusCode } as any, error)).toBe(level)
  })

  it('logs a request without its query string or headers, and a response with its status only', () => {
    const req = { method: 'GET', url: '/?query={me{email}}', remoteAddress: '10.0.0.1', headers: { 'user-agent': 'curl/8', cookie: 'access-token=secret' } }

    expect(options.serializers?.req(req)).toEqual({ method: 'GET', url: '/', remoteAddress: '10.0.0.1', userAgent: 'curl/8' })
    expect(options.serializers?.res({ statusCode: 200, headers: { 'set-cookie': 'secret' } })).toEqual({ statusCode: 200 })
  })

  it("logs the client's address that the gateway took from the proxy in front of it", () => {
    const req = { method: 'GET', url: '/', remoteAddress: '10.0.0.1', headers: {}, raw: { clientIp: '203.0.113.7' } }

    expect(options.serializers?.req(req)).toMatchObject({ remoteAddress: '203.0.113.7' })
  })
})
