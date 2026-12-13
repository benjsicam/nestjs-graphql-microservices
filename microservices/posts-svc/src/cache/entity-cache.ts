import { Inject, Injectable } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { PinoLogger } from 'nestjs-pino'

import Redis from 'ioredis'
import { ENV } from '../commons/env.constants'
import { ERROR_MESSAGES } from '../commons/error-messages'

/** The Redis client of the read cache, apart from any other Redis the application uses. */
export const CACHE_REDIS = 'CacheRedisClient'

/** How long a record stays cached, unless CACHE_TTL_SECONDS says otherwise. */
export const DEFAULT_TTL_SECONDS = 300

/**
 * How long, after a write starts and again once it ends, the written records are not cached again: longer than a
 * write or a read of the database can take (PgBouncer queues a query for 30 seconds at most), so that a read that
 * started before the write cannot cache what it read once the write is done, even if the renewal after the write
 * fails.
 */
export const WRITE_GUARD_MS = 60_000

// Marks a record that is being written. Never a cached record, which is a JSON object.
const WRITE_GUARD = ''

// Part of every key: a change to what is cached changes it, so that replicas of two versions never read each other's
// records during a rollout.
const KEY_VERSION = 'v1'

/** A write that must invalidate cached records, and cannot because the cache cannot be reached. */
export class CacheUnavailableError extends Error {
  constructor() {
    super(ERROR_MESSAGES.CACHE_UNAVAILABLE)
    this.name = CacheUnavailableError.name
  }
}

/**
 * A read-through cache of records by id, in Redis, shared by every replica of the service.
 *
 * Reads fail open: when Redis is down or slow, they read the database. Writes that change or delete cached records
 * fail closed: they first mark the records in Redis (WRITE_GUARD_MS) and do not happen when they cannot, so that a
 * record is never cached older than its last write, whichever replica wrote it. While a record is marked, reads go to
 * the database and do not cache it.
 */
@Injectable()
export class EntityCache {
  private readonly ttlMs: number

  constructor(
    @Inject(CACHE_REDIS) private readonly redis: Redis,
    configService: ConfigService,
    private readonly logger: PinoLogger
  ) {
    logger.setContext(EntityCache.name)

    this.ttlMs = (Number(configService.get<string>(ENV.CACHE_TTL_SECONDS)) || DEFAULT_TTL_SECONDS) * 1000
  }

  /**
   * The cached record of the entity with this id, or else the one `load` reads, which is then cached unless it is
   * missing or being written.
   */
  async read<T extends { id: string }>(entity: string, id: string, load: () => Promise<T | null>): Promise<T | null> {
    const [record = null] = await this.readMany(entity, [id], async () => {
      const loaded = await load()

      return loaded ? [loaded] : []
    })

    return record
  }

  /**
   * The records of these ids: those the cache holds, and the others from one call to `load`, which are then cached
   * unless they are being written. Records that do not exist are left out. In no particular order.
   */
  async readMany<T extends { id: string }>(entity: string, ids: string[], load: (ids: string[]) => Promise<T[]>): Promise<T[]> {
    if (ids.length === 0) return []

    const values = await this.get(ids.map((id) => this.key(entity, id)))

    if (!values) return load(ids)

    const cached = values.filter(Boolean).map((value) => JSON.parse(value) as T)
    const missing = ids.filter((_, index) => !values[index])
    const loaded = missing.length > 0 ? await load(missing) : []

    // Only after a miss: not while a record is being written (WRITE_GUARD)
    const fillable = new Set(ids.filter((_, index) => values[index] === null))

    await this.set(
      entity,
      loaded.filter(({ id }) => fillable.has(id))
    )

    return [...cached, ...loaded]
  }

  /**
   * Runs a write that changes or deletes the records of these ids, and uncaches them. The write does not run if they
   * cannot be uncached: CacheUnavailableError.
   */
  async write<T>(entity: string, ids: string[], write: () => Promise<T>): Promise<T> {
    if (ids.length === 0) return write()

    await this.guard(entity, ids)

    try {
      return await write()
    } finally {
      // Again, in case the write took long: a read that started during the write must not cache what it read
      await this.guard(entity, ids).catch((error: unknown) => this.logger.warn({ err: error, entity }, 'Cache write guard not renewed'))
    }
  }

  private key(entity: string, id: string): string {
    return `${entity}:${KEY_VERSION}:${id}`
  }

  // The cached values (null when there is none), or undefined when Redis cannot be reached
  private async get(keys: string[]): Promise<(string | null)[] | undefined> {
    if (this.redis.status !== 'ready') return undefined

    try {
      return await this.redis.mget(keys)
    } catch (error) {
      this.logger.warn({ err: error }, 'Cache read failed: reading from the database')

      return undefined
    }
  }

  private async set(entity: string, records: { id: string }[]): Promise<void> {
    if (records.length === 0) return

    const pipeline = this.redis.pipeline()

    // NX: a write that started since the miss has marked the key, and wins
    for (const record of records) pipeline.set(this.key(entity, record.id), JSON.stringify(record), 'PX', this.ttlMs, 'NX')

    try {
      const results = await pipeline.exec()
      const error = results.find(([failure]) => failure)?.[0]

      if (error) throw error
    } catch (error) {
      this.logger.warn({ err: error }, 'Cache fill failed')
    }
  }

  private async guard(entity: string, ids: string[]): Promise<void> {
    if (this.redis.status !== 'ready') throw new CacheUnavailableError()

    const multi = this.redis.multi()

    for (const id of ids) multi.set(this.key(entity, id), WRITE_GUARD, 'PX', WRITE_GUARD_MS)

    const results = await multi.exec().catch(() => null)

    if (!results || results.some(([error]) => error)) throw new CacheUnavailableError()
  }
}
