import { Inject, Injectable } from '@nestjs/common'
import Redis from 'ioredis'

import { REDIS } from '../redis/redis.module'
import { TOKEN_VERSION_KEY_PREFIX } from './auth.constants'

/**
 * A version per account, carried by its access and refresh tokens (the `ver` claim). Raising it makes every token
 * issued before invalid at once, on every replica: all sessions are revoked. Accounts start at version 0, so only
 * accounts whose tokens were revoked have a key. The key does not expire: if it did, the version would go back to 0
 * while tokens with the higher one were still in use.
 */
@Injectable()
export class TokenVersions {
  constructor(@Inject(REDIS) private readonly redis: Redis) {}

  async current(userId: string): Promise<number> {
    return Number(await this.redis.get(this.key(userId)))
  }

  /** Revokes every token of the account, and returns the version of the tokens issued from now on. */
  async revokeAll(userId: string): Promise<number> {
    return this.redis.incr(this.key(userId))
  }

  private key(userId: string): string {
    return `${TOKEN_VERSION_KEY_PREFIX}:${userId}`
  }
}
