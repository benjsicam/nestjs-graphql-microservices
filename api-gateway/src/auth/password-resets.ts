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

// Uses up a token: if the account's reset key holds the token's hash, moves it to the account's pending key, with the
// time it had left, and says whether it did. A reset in progress keeps it there until it succeeds or fails.
const CONSUME = `
if redis.call('GET', KEYS[1]) ~= ARGV[1] then return 0 end
redis.call('RENAME', KEYS[1], KEYS[2])
return 1
`

// Puts a used token back, with its original deadline: only while it is still pending (not revoked or expired) and the
// account has had no new link since
const RESTORE = `
if redis.call('GET', KEYS[2]) ~= ARGV[1] or redis.call('EXISTS', KEYS[1]) == 1 then return 0 end
redis.call('RENAME', KEYS[2], KEYS[1])
return 1
`

// Forgets a used token once its reset has succeeded, unless another reset has used a newer one since
const DISCARD = `
if redis.call('GET', KEYS[1]) == ARGV[1] then redis.call('DEL', KEYS[1]) end
return 1
`

/** A used token: its account, and what to do with it once the reset has succeeded or failed. */
export interface PasswordResetClaim {
  userId: string
  /**
   * Makes the token work again, until its original deadline, unless it was revoked or the account has had a new link
   * since: for a reset that failed before the password changed.
   */
  restore(): Promise<void>
  /** Forgets the token for good, once the password has changed. */
  discard(): Promise<void>
}

/**
 * Password reset tokens, in Redis so that every gateway replica knows them. A token is the account's id and 256
 * random bits, sent only in the mail: Redis keeps the SHA-256 of the token, so that a copy of Redis does not give
 * working links. Each account has one key, which holds its one valid token: a new request replaces the previous link,
 * and every change (create, use, revoke) is a single atomic Redis command or script. A token being used moves to a
 * pending key, so that a failed reset can put it back as it was, and a revoke meanwhile still revokes it. A token works once, for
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
    const keys = [this.key(userId), this.pendingKey(userId)]
    const tokenHash = hash(token)

    if ((await this.redis.eval(CONSUME, 2, ...keys, tokenHash)) !== 1) return null

    return {
      userId,
      restore: async () => {
        await this.redis.eval(RESTORE, 2, ...keys, tokenHash)
      },
      discard: async () => {
        await this.redis.eval(DISCARD, 1, keys[1], tokenHash)
      }
    }
  }

  /** Revokes the account's reset link, if it has one: after its password or email changes, an older link must not work. */
  async revoke(userId: string): Promise<void> {
    await this.redis.del(this.key(userId), this.pendingKey(userId))
  }

  private key(userId: string): string {
    return `${PASSWORD_RESET_KEY_PREFIX}:${userId}`
  }

  /** Where a token waits while a reset that used it is in progress. */
  private pendingKey(userId: string): string {
    return `${PASSWORD_RESET_KEY_PREFIX}-pending:${userId}`
  }
}
