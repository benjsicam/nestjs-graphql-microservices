import { createHash } from 'crypto'

import { Inject, Injectable } from '@nestjs/common'
import { GraphQLError } from 'graphql'
import Redis from 'ioredis'
import { PinoLogger } from 'nestjs-pino'

import { REDIS } from '../redis/redis.module'
import { RATE_LIMIT_KEY_PREFIX } from './auth.constants'
import { ERROR_CODES, ERROR_MESSAGES } from '../graphql/errors'

export interface RateLimit {
  /** Requests allowed in a window */
  limit: number
  /** Window length, in milliseconds */
  windowMs: number
}

const MINUTE = 60 * 1000

/**
 * The limits of the auth mutations. They are counted in Redis, so they hold across every gateway replica.
 * - login: every attempt per client IP, against password spraying. Failed attempts only, per account (the email as
 *   typed, known or not) and client IP, against guessing one account's password; and per account from every IP, at a
 *   higher limit, against guessing it from many IPs. Someone else's wrong passwords then lock the owner out only
 *   after the higher limit, not after the lower one. A successful login clears its account's counts.
 * - signup: per client IP, against mass account creation and probing for taken emails.
 * - refreshToken: per client IP.
 * - updateEmail and updatePassword: per account, together, since both check the current password: against guessing
 *   it with a stolen access token. A successful update clears the count.
 * - forgotPassword: per client IP, and per account (the email as typed, known or not), so that nobody can flood an
 *   inbox with reset mails.
 * - resetPassword: per client IP.
 */
export const RATE_LIMITS = {
  loginPerIp: { limit: 50, windowMs: 15 * MINUTE },
  loginFailuresPerAccountAndIp: { limit: 10, windowMs: 15 * MINUTE },
  loginFailuresPerAccount: { limit: 100, windowMs: 15 * MINUTE },
  signupPerIp: { limit: 10, windowMs: 60 * MINUTE },
  refreshPerIp: { limit: 120, windowMs: 15 * MINUTE },
  passwordCheckPerAccount: { limit: 10, windowMs: 15 * MINUTE },
  forgotPasswordPerIp: { limit: 10, windowMs: 60 * MINUTE },
  forgotPasswordPerAccount: { limit: 3, windowMs: 60 * MINUTE },
  resetPasswordPerIp: { limit: 20, windowMs: 15 * MINUTE }
} satisfies Record<string, RateLimit>

export type RateLimitName = keyof typeof RATE_LIMITS

// A fixed window: the first hit of a window starts its expiry. Returns the count and the time left in the window.
const HIT = `
local count = redis.call('INCR', KEYS[1])
if count == 1 then redis.call('PEXPIRE', KEYS[1], ARGV[1]) end
return { count, redis.call('PTTL', KEYS[1]) }
`

// Counts a hit against every key (ARGV: the limit and window of each key, in turn), but only if none of them is
// used up yet: all or nothing, at once. Returns 0, or the time left in the window of a key that was used up.
const RESERVE = `
for i = 1, #KEYS do
  if tonumber(redis.call('GET', KEYS[i]) or '0') >= tonumber(ARGV[2 * i - 1]) then
    return math.max(1, redis.call('PTTL', KEYS[i]))
  end
end
for i = 1, #KEYS do
  if redis.call('INCR', KEYS[i]) == 1 then redis.call('PEXPIRE', KEYS[i], ARGV[2 * i]) end
end
return 0
`

// Takes one hit back from every key that still counts one
const RELEASE = `
for i = 1, #KEYS do
  if tonumber(redis.call('GET', KEYS[i]) or '0') > 0 then redis.call('DECR', KEYS[i]) end
end
return 0
`

/** A key for an account that does not keep the email itself in Redis. Emails differing only in case share it. */
export const accountKey = (email: string): string => createHash('sha256').update(email.trim().toLowerCase()).digest('base64url')

/**
 * The error of a request over a limit. It is the same whichever limit was hit, and whether or not the account
 * exists. The HTTP status is 429, with Retry-After.
 */
export const tooManyRequestsError = (retryAfter: number): GraphQLError =>
  new GraphQLError(ERROR_MESSAGES.TOO_MANY_ATTEMPTS, {
    extensions: { code: ERROR_CODES.TOO_MANY_REQUESTS, retryAfter, http: { status: 429, headers: { 'retry-after': String(retryAfter) } } }
  })

@Injectable()
export class RateLimiter {
  constructor(
    @Inject(REDIS) private readonly redis: Redis,
    private readonly logger: PinoLogger
  ) {
    logger.setContext(RateLimiter.name)
  }

  /** Counts a request against each of the limits (name and key), and throws if any of them is exceeded. */
  async consume(...hits: [RateLimitName, string][]): Promise<void> {
    const results = await Promise.all(
      hits.map(async ([name, key]) => {
        const { limit, windowMs } = RATE_LIMITS[name]
        const [count, ttl] = (await this.redis.eval(HIT, 1, this.key(name, key), windowMs)) as [number, number]

        if (count <= limit) return 0

        // The key is a client address or a hashed email or an account id, which tells nothing more than the name
        this.logger.warn({ rateLimit: name, limit, windowMs }, 'Rate limit exceeded')

        return Math.max(1, Math.ceil(ttl / 1000))
      })
    )

    const retryAfter = Math.max(...results)

    if (retryAfter > 0) throw tooManyRequestsError(retryAfter)
  }

  /**
   * Counts a request against every limit, at once, unless one of them is already used up: then it counts nothing,
   * and throws. For limits that only count failures: the caller gives the reservation back with reset once the
   * request succeeds. Parallel requests cannot all pass a limit that none of them has counted against yet.
   */
  async reserve(...hits: [RateLimitName, string][]): Promise<void> {
    const ttl = (await this.redis.eval(
      RESERVE,
      hits.length,
      ...hits.map(([name, key]) => this.key(name, key)),
      ...hits.flatMap(([name]) => [RATE_LIMITS[name].limit, RATE_LIMITS[name].windowMs])
    )) as number

    if (ttl <= 0) return

    this.logger.warn({ rateLimits: hits.map(([name]) => name) }, 'Rate limit exceeded')

    throw tooManyRequestsError(Math.max(1, Math.ceil(ttl / 1000)))
  }

  /** Gives a reservation back, for a request that neither failed nor succeeded, such as one a service error ended. */
  async release(...hits: [RateLimitName, string][]): Promise<void> {
    await this.redis.eval(RELEASE, hits.length, ...hits.map(([name, key]) => this.key(name, key)))
  }

  /** Clears a count, such as an account's failed logins once it logs in. */
  async reset(name: RateLimitName, key: string): Promise<void> {
    await this.redis.del(this.key(name, key))
  }

  private key(name: RateLimitName, key: string): string {
    return `${RATE_LIMIT_KEY_PREFIX}:${name}:${key}`
  }
}
