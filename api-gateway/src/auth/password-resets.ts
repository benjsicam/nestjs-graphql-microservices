import { createHash, randomBytes } from 'crypto'

import { Inject, Injectable } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import Redis from 'ioredis'

import { REDIS } from '../redis/redis.module'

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

/**
 * Password reset tokens, in Redis so that every gateway replica knows them. A token is 256 random bits, sent only in
 * the mail: Redis keeps its SHA-256, so that a copy of Redis does not give working links. An account has one token
 * at a time (a new request replaces the previous link), which works once, for PASSWORD_RESET_TTL_MINUTES.
 */
@Injectable()
export class PasswordResets {
  private readonly url: URL

  constructor(
    @Inject(REDIS) private readonly redis: Redis,
    configService: ConfigService
  ) {
    this.url = passwordResetUrl(configService.get<string>('PASSWORD_RESET_URL'))
  }

  /** Creates the account's reset token, revoking any earlier one, and returns the link to send it in. */
  async create(userId: string): Promise<string> {
    const token = randomBytes(32).toString('base64url')
    const ttlMs = PASSWORD_RESET_TTL_MINUTES * 60 * 1000

    await this.revoke(userId)
    await this.redis
      .multi()
      .set(this.tokenKey(hash(token)), userId, 'PX', ttlMs)
      .set(this.accountKey(userId), hash(token), 'PX', ttlMs)
      .exec()

    const link = new URL(this.url)

    link.searchParams.set('token', token)

    return link.toString()
  }

  /** Uses up a token: returns its account, or null if the token is unknown, expired or already used. */
  async consume(token: string): Promise<string | null> {
    const userId = await this.redis.getdel(this.tokenKey(hash(token)))

    if (userId) await this.redis.del(this.accountKey(userId))

    return userId
  }

  /** Revokes the account's reset link, if it has one: after its password or email changes, an older link must not work. */
  async revoke(userId: string): Promise<void> {
    const tokenHash = await this.redis.getdel(this.accountKey(userId))

    if (tokenHash) await this.redis.del(this.tokenKey(tokenHash))
  }

  private tokenKey(tokenHash: string): string {
    return `password-reset:${tokenHash}`
  }

  private accountKey(userId: string): string {
    return `password-reset-account:${userId}`
  }
}
