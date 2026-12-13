import { afterEach, describe, expect, it, vi } from 'vitest'

import { PinoLogger } from 'nestjs-pino'
import pino from 'pino'

import { exitOnFatal, handleProcessErrors } from './process-handlers'

describe('process-handlers', () => {
  afterEach(() => {
    vi.restoreAllMocks()
    process.removeAllListeners('unhandledRejection')
    process.removeAllListeners('uncaughtException')
  })

  it('logs the error as fatal, then exits with 1 once the logs are flushed', () => {
    const root = pino({ level: 'silent' })
    const fatal = vi.spyOn(root, 'fatal')
    const exit = vi.fn()
    const error = new Error('boom')

    vi.spyOn(PinoLogger, 'root', 'get').mockReturnValue(root)
    vi.spyOn(root, 'flush').mockImplementation((done) => done?.())

    exitOnFatal('Failed to start', exit)(error)

    expect(fatal).toHaveBeenCalledWith({ err: error }, 'Failed to start')
    expect(exit).toHaveBeenCalledWith(1)
  })

  it('logs with a logger of its own before the application has one', async () => {
    const exit = vi.fn()

    vi.spyOn(PinoLogger, 'root', 'get').mockReturnValue(undefined as unknown as pino.Logger)
    vi.spyOn(process.stdout, 'write').mockReturnValue(true)

    exitOnFatal('Failed to start', exit)(new Error('boom'))

    await vi.waitFor(() => expect(exit).toHaveBeenCalledWith(1))
  })

  it('exits the process by default', () => {
    const exit = vi.spyOn(process, 'exit').mockReturnValue(undefined as never)

    vi.spyOn(PinoLogger, 'root', 'get').mockReturnValue(pino({ level: 'silent' }))

    exitOnFatal('Failed to start')(new Error('boom'))

    expect(exit).toHaveBeenCalledWith(1)
  })

  it('exits on unhandled rejections and uncaught exceptions', () => {
    const exit = vi.fn()

    vi.spyOn(PinoLogger, 'root', 'get').mockReturnValue(pino({ level: 'silent' }))

    handleProcessErrors(exit)

    process.emit('unhandledRejection', new Error('rejected'), Promise.resolve())
    process.emit('uncaughtException', new Error('thrown'))

    expect(exit).toHaveBeenCalledTimes(2)
  })
})
