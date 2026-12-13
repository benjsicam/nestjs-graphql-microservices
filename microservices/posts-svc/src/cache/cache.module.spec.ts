import { EventEmitter } from 'node:events'

import { beforeEach, describe, expect, it, vi } from 'vitest'

import { PinoLogger } from 'nestjs-pino'
import Redis from 'ioredis'

import { CacheModule } from './cache.module'

describe('CacheModule', () => {
  let redis: EventEmitter & { connect: ReturnType<typeof vi.fn>; disconnect: ReturnType<typeof vi.fn> }
  let logger: { setContext: ReturnType<typeof vi.fn>; warn: ReturnType<typeof vi.fn>; info: ReturnType<typeof vi.fn> }
  let module: CacheModule

  beforeEach(() => {
    redis = Object.assign(new EventEmitter(), { connect: vi.fn().mockRejectedValue(new Error('ECONNREFUSED')), disconnect: vi.fn() })
    logger = { setContext: vi.fn(), warn: vi.fn(), info: vi.fn() }
    module = new CacheModule(redis as unknown as Redis, logger as unknown as PinoLogger)
  })

  it('connects without waiting for Redis', () => {
    module.onModuleInit()

    expect(redis.connect).toHaveBeenCalled()
  })

  it('logs once when the cache goes away and once when it is back', () => {
    module.onModuleInit()
    const error = new Error('ECONNREFUSED')

    redis.emit('ready')
    redis.emit('error', error)
    redis.emit('error', new Error('ECONNREFUSED again'))
    redis.emit('ready')
    redis.emit('ready')

    expect(logger.warn).toHaveBeenCalledTimes(1)
    expect(logger.warn).toHaveBeenCalledWith({ err: error }, 'Cache unavailable: reading from the database')
    expect(logger.info).toHaveBeenCalledTimes(1)
    expect(logger.info).toHaveBeenCalledWith('Cache available again')
  })

  it('disconnects on shutdown', () => {
    module.onApplicationShutdown()

    expect(redis.disconnect).toHaveBeenCalled()
  })
})
