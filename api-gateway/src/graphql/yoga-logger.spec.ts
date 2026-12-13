import { describe, expect, it, vi } from 'vitest'

import { PinoLogger } from 'nestjs-pino'
import pino from 'pino'

import { yogaLogger, yogaLogLevel } from './yoga-logger'

describe('yogaLogger', () => {
  it.each([
    [undefined, 'warn'],
    ['info', 'warn'],
    ['debug', 'debug'],
    ['trace', 'trace'],
    ['warn', 'warn'],
    ['error', 'error'],
    ['fatal', 'error'],
    ['silent', false]
  ])('logs at Yoga level %p for LOG_LEVEL %s', (LOG_LEVEL, level) => {
    expect(yogaLogLevel({ LOG_LEVEL })).toBe(level)
  })

  const setup = (LOG_LEVEL = 'debug') => {
    const root = pino({ level: 'silent' })
    const spies = { debug: vi.spyOn(root, 'debug'), warn: vi.spyOn(root, 'warn'), error: vi.spyOn(root, 'error') }

    return { spies, logger: yogaLogger({ LOG_LEVEL }, () => root) }
  }

  it("writes through the application's logger, with Yoga's attributes", () => {
    const { spies, logger } = setup()

    logger.child({ requestId: 'req-1' }).debug({ status: 200 }, 'Request processed')
    logger.warn('Careful')
    logger.warn({ attempt: 2 })

    expect(spies.debug).toHaveBeenCalledWith({ requestId: 'req-1', status: 200 }, 'Request processed')
    expect(spies.warn).toHaveBeenCalledWith({}, 'Careful')
    expect(spies.warn).toHaveBeenCalledWith({ attempt: 2 }, undefined)
  })

  it('leaves the errors it masks to maskError, which logs them in full', () => {
    const { spies, logger } = setup()

    logger.error({ err: new Error('boom') })
    logger.error({ reason: 'other' }, 'Something else')

    expect(spies.error).toHaveBeenCalledTimes(1)
    expect(spies.error).toHaveBeenCalledWith({ reason: 'other' }, 'Something else')
  })

  it('logs nothing below its level', () => {
    const { spies, logger } = setup('info')

    logger.debug('Request processed')

    expect(spies.debug).not.toHaveBeenCalled()
  })

  it("writes through the application's root logger by default", () => {
    const root = pino({ level: 'silent' })
    const warn = vi.spyOn(root, 'warn')

    vi.spyOn(PinoLogger, 'root', 'get').mockReturnValue(root)

    yogaLogger({}).warn('Careful')

    expect(warn).toHaveBeenCalledWith({}, 'Careful')
    vi.restoreAllMocks()
  })
})
