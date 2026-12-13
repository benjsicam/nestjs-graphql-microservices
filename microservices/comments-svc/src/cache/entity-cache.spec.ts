import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { ConfigService } from '@nestjs/config'
import { PinoLogger } from 'nestjs-pino'

import Redis from 'ioredis'
import RedisMock from 'ioredis-mock'

import { CacheUnavailableError, DEFAULT_TTL_SECONDS, EntityCache, WRITE_GUARD_MS } from './entity-cache'

const ID = '0193b7a8-0000-7000-8000-000000000001'
const KEY = `comment:v1:${ID}`

describe('EntityCache', () => {
  let redis: Redis
  let logger: { setContext: ReturnType<typeof vi.fn>; warn: ReturnType<typeof vi.fn> }
  let cache: EntityCache
  // ioredis-mock has no connection status
  let status: string

  const config = (env: Record<string, string> = {}) => ({ get: (key: string) => env[key] }) as unknown as ConfigService

  beforeAll(() => {
    redis = new RedisMock() as unknown as Redis
    Object.defineProperty(redis, 'status', { get: () => status })
  })

  beforeEach(async () => {
    status = 'ready'
    await redis.flushall()
    logger = { setContext: vi.fn(), warn: vi.fn() }
    cache = new EntityCache(redis, config(), logger as unknown as PinoLogger)
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  describe('read', () => {
    it('loads a missing record and caches it for the default TTL', async () => {
      const load = vi.fn().mockResolvedValue({ id: ID, name: 'Ada' })

      await expect(cache.read('comment', ID, load)).resolves.toEqual({ id: ID, name: 'Ada' })
      await expect(redis.get(KEY)).resolves.toBe(JSON.stringify({ id: ID, name: 'Ada' }))
      expect(await redis.pttl(KEY)).toBeGreaterThan((DEFAULT_TTL_SECONDS - 5) * 1000)

      await expect(cache.read('comment', ID, load)).resolves.toEqual({ id: ID, name: 'Ada' })
      expect(load).toHaveBeenCalledTimes(1)
    })

    it('takes the TTL from CACHE_TTL_SECONDS', async () => {
      cache = new EntityCache(redis, config({ CACHE_TTL_SECONDS: '30' }), logger as unknown as PinoLogger)

      await cache.read('comment', ID, async () => ({ id: ID }))

      const ttl = await redis.pttl(KEY)
      expect(ttl).toBeGreaterThan(25_000)
      expect(ttl).toBeLessThanOrEqual(30_000)
    })

    it('does not cache a record that does not exist', async () => {
      await expect(cache.read('comment', ID, async () => null)).resolves.toBeNull()
      await expect(redis.exists(KEY)).resolves.toBe(0)
    })

    it('reads the database, without caching, while the record is being written', async () => {
      await cache.write('comment', [ID], async () => undefined)
      const load = vi.fn().mockResolvedValue({ id: ID, name: 'Ada' })

      await expect(cache.read('comment', ID, load)).resolves.toEqual({ id: ID, name: 'Ada' })
      await expect(redis.get(KEY)).resolves.toBe('')
    })

    it('reads the database while Redis is not connected', async () => {
      status = 'reconnecting'
      const get = vi.spyOn(redis, 'get')

      await expect(cache.read('comment', ID, async () => ({ id: ID }))).resolves.toEqual({ id: ID })
      expect(get).not.toHaveBeenCalled()
    })

    it('reads the database, without caching, when Redis fails', async () => {
      const error = new Error('Command timed out')
      vi.spyOn(redis, 'mget').mockRejectedValue(error)
      const pipeline = vi.spyOn(redis, 'pipeline')

      await expect(cache.read('comment', ID, async () => ({ id: ID }))).resolves.toEqual({ id: ID })
      expect(pipeline).not.toHaveBeenCalled()
      expect(logger.warn).toHaveBeenCalledWith({ err: error }, 'Cache read failed: reading from the database')
    })

    it('still answers when the record cannot be cached', async () => {
      const error = new Error('OOM command not allowed')
      const failing = (exec: () => Promise<unknown>) => vi.spyOn(redis, 'pipeline').mockReturnValueOnce({ set: vi.fn(), exec } as any)

      failing(async () => [[error, null]])
      await expect(cache.read('comment', ID, async () => ({ id: ID }))).resolves.toEqual({ id: ID })

      failing(async () => [[null, 'OK']])
      await expect(cache.read('comment', ID, async () => ({ id: ID }))).resolves.toEqual({ id: ID })

      failing(() => Promise.reject(error))
      await expect(cache.read('comment', ID, async () => ({ id: ID }))).resolves.toEqual({ id: ID })

      expect(logger.warn).toHaveBeenCalledTimes(2)
      expect(logger.warn).toHaveBeenCalledWith({ err: error }, 'Cache fill failed')
    })

    it('does not overwrite a write that started after the miss', async () => {
      const load = async () => {
        // A write on another replica, between this read's miss and its fill
        await cache.write('comment', [ID], async () => undefined)

        return { id: ID, name: 'stale' }
      }

      await expect(cache.read('comment', ID, load)).resolves.toEqual({ id: ID, name: 'stale' })
      await expect(redis.get(KEY)).resolves.toBe('')
    })
  })

  describe('readMany', () => {
    const OTHER = '0193b7a8-0000-7000-8000-000000000002'
    const MISSING = '0193b7a8-0000-7000-8000-000000000003'

    it('reads the cached records, and the others with one load, which it caches', async () => {
      await redis.set(KEY, JSON.stringify({ id: ID, name: 'cached' }))
      const load = vi.fn().mockResolvedValue([{ id: OTHER, name: 'loaded' }])

      const records = await cache.readMany('comment', [ID, OTHER, MISSING], load)

      expect(records).toEqual([
        { id: ID, name: 'cached' },
        { id: OTHER, name: 'loaded' }
      ])
      expect(load).toHaveBeenCalledWith([OTHER, MISSING])
      await expect(redis.get(`comment:v1:${OTHER}`)).resolves.toBe(JSON.stringify({ id: OTHER, name: 'loaded' }))
      await expect(redis.exists(`comment:v1:${MISSING}`)).resolves.toBe(0)
    })

    it('reads nothing for no ids', async () => {
      const mget = vi.spyOn(redis, 'mget')
      const load = vi.fn()

      await expect(cache.readMany('comment', [], load)).resolves.toEqual([])
      expect(mget).not.toHaveBeenCalled()
      expect(load).not.toHaveBeenCalled()
    })

    it('does not load when every record is cached', async () => {
      await redis.set(KEY, JSON.stringify({ id: ID }))
      const load = vi.fn()

      await expect(cache.readMany('comment', [ID], load)).resolves.toEqual([{ id: ID }])
      expect(load).not.toHaveBeenCalled()
    })

    it('loads, without caching, the records being written', async () => {
      await cache.write('comment', [ID], async () => undefined)

      await expect(cache.readMany('comment', [ID, OTHER], async () => [{ id: ID }, { id: OTHER }])).resolves.toEqual([{ id: ID }, { id: OTHER }])
      await expect(redis.get(KEY)).resolves.toBe('')
      await expect(redis.exists(`comment:v1:${OTHER}`)).resolves.toBe(1)
    })

    it('loads every record while Redis is not connected', async () => {
      status = 'reconnecting'
      const load = vi.fn().mockResolvedValue([{ id: ID }])

      await expect(cache.readMany('comment', [ID, OTHER], load)).resolves.toEqual([{ id: ID }])
      expect(load).toHaveBeenCalledWith([ID, OTHER])
    })
  })

  describe('write', () => {
    it('uncaches the records, and keeps them uncached for a while', async () => {
      await redis.set(KEY, JSON.stringify({ id: ID }))
      const write = vi.fn().mockResolvedValue('written')

      await expect(cache.write('comment', [ID], write)).resolves.toBe('written')
      await expect(redis.get(KEY)).resolves.toBe('')
      expect(await redis.pttl(KEY)).toBeGreaterThan(WRITE_GUARD_MS - 1000)
    })

    it('marks the records before the write', async () => {
      await redis.set(KEY, JSON.stringify({ id: ID }))

      await cache.write('comment', [ID], async () => {
        await expect(redis.get(KEY)).resolves.toBe('')
      })
    })

    it('runs a write without records as it is', async () => {
      const multi = vi.spyOn(redis, 'multi')

      await expect(cache.write('comment', [], async () => 'written')).resolves.toBe('written')
      expect(multi).not.toHaveBeenCalled()
    })

    it('does not write while Redis is not connected', async () => {
      status = 'reconnecting'
      const write = vi.fn()

      await expect(cache.write('comment', [ID], write)).rejects.toBeInstanceOf(CacheUnavailableError)
      expect(write).not.toHaveBeenCalled()
    })

    it('does not write when the records cannot be marked', async () => {
      const write = vi.fn()
      const failing = (exec: () => Promise<unknown>) => vi.spyOn(redis, 'multi').mockReturnValueOnce({ set: vi.fn(), exec } as any)

      failing(async () => [[new Error('READONLY'), null]])
      await expect(cache.write('comment', [ID], write)).rejects.toThrow('The cache is unavailable.')

      failing(async () => null)
      await expect(cache.write('comment', [ID], write)).rejects.toBeInstanceOf(CacheUnavailableError)

      failing(() => Promise.reject(new Error('Connection is closed.')))
      await expect(cache.write('comment', [ID], write)).rejects.toBeInstanceOf(CacheUnavailableError)

      expect(write).not.toHaveBeenCalled()
    })

    it('marks the records again after a failed write, and passes its error on', async () => {
      const error = new Error('write failed')
      const multi = vi.spyOn(redis, 'multi')

      await expect(cache.write('comment', [ID], () => Promise.reject(error))).rejects.toBe(error)
      expect(multi).toHaveBeenCalledTimes(2)
    })

    it('keeps the result of the write when the records cannot be marked again', async () => {
      const write = async () => {
        status = 'reconnecting'

        return 'written'
      }

      await expect(cache.write('comment', [ID], write)).resolves.toBe('written')
      expect(logger.warn).toHaveBeenCalledWith({ err: expect.any(CacheUnavailableError), entity: 'comment' }, 'Cache write guard not renewed')
    })
  })
})
