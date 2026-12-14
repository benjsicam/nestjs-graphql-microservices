import { createHash, randomBytes } from 'crypto'

import { Inject, Injectable } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import Redis from 'ioredis'

import { REDIS } from '../redis/redis.module'
import { ENV } from '../commons/env.constants'
import { PASSWORD_RESET_KEY_PREFIX } from './auth.constants'

/** How long a password reset link works. */
export const PASSWORD_RESET_TTL_MINUTES = 30

const hash = (token: string): string => createHash('sha256').update(token).digest('base64url')

/**
 * The web app's page that a reset link leads to, from PASSWORD_RESET_URL: an http(s) URL, or the gateway does not start.
 */
export const passwordResetUrl = (value?: string): URL => {
  let url: URL

  try {
    url = new URL(value ?? '')
  } catch {
    throw new Error('PASSWORD_RESET_URL must be the URL of the page where users choose a new password')
  }

  if (!['https:', 'http:'].includes(url.protocol)) throw new Error('PASSWORD_RESET_URL must be an http(s) URL')

  return url
}

// Marks a stored hash as used by a reset still in progress
const CLAIMED_PREFIX = 'claimed:'

// Uses up a token: if the account's reset key holds the token's hash, marks it as claimed, keeping the key's expiry,
// and returns 1; returns 0 if it did not hold it. The claimed key matches no token, so the link no longer works, but
// it still expires when the link would have, and a revoke or a newer link removes or replaces it.
const CONSUME = `
if redis.call('GET', KEYS[1]) ~= ARGV[1] then return 0 end
local ttl = redis.call('PTTL', KEYS[1])
if ttl < 1 then return 0 end
redis.call('SET', KEYS[1], ARGV[2], 'PX', ttl)
return 1
`

// Makes a claimed token work again, until its original expiry: only if the key is still this token's claim, so that
// neither a revoke nor a newer link since is undone.
const RESTORE = `
if redis.call('GET', KEYS[1]) ~= ARGV[2] then return 0 end
local ttl = redis.call('PTTL', KEYS[1])
if ttl < 1 then return 0 end
redis.call('SET', KEYS[1], ARGV[1], 'PX', ttl)
return 1
`

// Ends a claim once its reset has succeeded
const RELEASE = `
if redis.call('GET', KEYS[1]) ~= ARGV[1] then return 0 end
return redis.call('DEL', KEYS[1])
`

/** A used token: its account, and a way to make it work again if the reset fails after all. */
export interface PasswordResetClaim {
  userId: string
  /**
   * Makes the token work again, until it would have expired, unless the account has had a new link or a revoke
   * since: for a reset that failed before the password changed.
   */
  restore(): Promise<void>
  /** Ends the claim, once the password has changed. */
  release(): Promise<void>
}

/**
 * Password reset tokens, in Redis so that every gateway replica knows them. A token is the account's id and 256
 * random bits, sent only in the mail: Redis keeps the SHA-256 of the token, so that a copy of Redis does not give
 * working links. Each account has one key, which holds its one valid token: a new request replaces the previous link,
 * and every change (create, use, revoke) is a single atomic Redis command or script. A token works once, for
 * PASSWORD_RESET_TTL_MINUTES.
 */
@Injectable()
export class PasswordResets {
  private readonly url: URL

  constructor(
    @Inject(REDIS) private readonly redis: Redis,
    configService: ConfigService
  ) {
    this.url = passwordResetUrl(configService.get<string>(ENV.PASSWORD_RESET_URL))
  }

  /** Creates the account's reset token, replacing any earlier one, and returns the link to send it in. */
  async create(userId: string): Promise<string> {
    const token = `${userId}.${randomBytes(32).toString('base64url')}`

    await this.redis.set(this.key(userId), hash(token), 'PX', PASSWORD_RESET_TTL_MINUTES * 60 * 1000)

    const link = new URL(this.url)

    link.searchParams.set('token', token)

    return link.toString()
  }

  /**
   * Uses up a token, at once, so that two requests cannot both use it: returns its account, or null if the token is
   * unknown, expired, replaced or already used.
   */
  async consume(token: string): Promise<PasswordResetClaim | null> {
    const separator = token.lastIndexOf('.')

    if (separator <= 0) return null

    const userId = token.slice(0, separator)
    const key = this.key(userId)
    const hashed = hash(token)
    const claimed = `${CLAIMED_PREFIX}${hashed}`

    if (!(await this.redis.eval(CONSUME, 1, key, hashed, claimed))) return null

    return {
      userId,
      restore: async () => {
        await this.redis.eval(RESTORE, 1, key, hashed, claimed)
      },
      release: async () => {
        await this.redis.eval(RELEASE, 1, key, claimed)
      }
    }
  }

  /** Revokes the account's reset link, if it has one: after its password or email changes, an older link must not work. */
  async revoke(userId: string): Promise<void> {
    await this.redis.del(this.key(userId))
  }

  private key(userId: string): string {
    return `${PASSWORD_RESET_KEY_PREFIX}:${userId}`
  }
}
