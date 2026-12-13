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

// Uses up a token: deletes the account's reset key if it holds the token's hash, and says whether it did
const CONSUME = `
if redis.call('GET', KEYS[1]) == ARGV[1] then return redis.call('DEL', KEYS[1]) end
return 0
`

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

  /** Uses up a token: returns its account, or null if the token is unknown, expired, replaced or already used. */
  async consume(token: string): Promise<string | null> {
    const separator = token.lastIndexOf('.')

    if (separator <= 0) return null

    const userId = token.slice(0, separator)

    return (await this.redis.eval(CONSUME, 1, this.key(userId), hash(token))) === 1 ? userId : null
  }

  /** Revokes the account's reset link, if it has one: after its password or email changes, an older link must not work. */
  async revoke(userId: string): Promise<void> {
    await this.redis.del(this.key(userId))
  }

  private key(userId: string): string {
    return `${PASSWORD_RESET_KEY_PREFIX}:${userId}`
  }
}
