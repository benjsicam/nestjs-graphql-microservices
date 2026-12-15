import { Writable } from 'node:stream'

import { describe, expect, it } from 'vitest'
import pino from 'pino'

import { isPretty, logLevel, loggerOptions, SERVICE_NAME } from './logger.options'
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
