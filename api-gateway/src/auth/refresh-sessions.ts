import { Inject, Injectable } from '@nestjs/common'
import Redis from 'ioredis'

import { REDIS } from '../redis/redis.module'
import { REFRESH_SESSION_KEY_PREFIX } from './auth.constants'

// Moves a session to its next token, only if the token presented is its current one. Any other token of the session
// is one that was already used: a copy, possibly stolen, so the whole session is revoked.
const ROTATE = `
local current = redis.call('GET', KEYS[1])
if current == ARGV[1] then
  redis.call('SET', KEYS[1], ARGV[2], 'PX', ARGV[3])
  return 1
end
if current then redis.call('DEL', KEYS[1]) end
return 0
`

/**
 * The server-side state of refresh tokens. A login starts a session (the token's `fam` claim), which holds the id
 * (`jti`) of its one valid refresh token. Refreshing replaces that token with a new one; logging out deletes the
 * session. A key expires with its token, so Redis keeps no session longer than its last token is valid.
 */
@Injectable()
export class RefreshSessions {
  constructor(@Inject(REDIS) private readonly redis: Redis) {}

  async start(session: string, tokenId: string, ttlMs: number): Promise<void> {
    await this.redis.set(this.key(session), tokenId, 'PX', ttlMs)
  }

  /** Whether tokenId was the session's current token, now replaced by nextTokenId. If not, the session is revoked. */
  async rotate(session: string, tokenId: string, nextTokenId: string, ttlMs: number): Promise<boolean> {
    return (await this.redis.eval(ROTATE, 1, this.key(session), tokenId, nextTokenId, ttlMs)) === 1
  }

  async revoke(session: string): Promise<void> {
    await this.redis.del(this.key(session))
  }

  private key(session: string): string {
    return `${REFRESH_SESSION_KEY_PREFIX}:${session}`
  }
}
