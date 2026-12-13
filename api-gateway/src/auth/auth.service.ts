import { randomUUID } from 'crypto'

import { Injectable, Inject } from '@nestjs/common'
import { JwtService } from '@nestjs/jwt'
import { PinoLogger } from 'nestjs-pino'

import { RefreshSessions } from './refresh-sessions'

import { User } from '../users/user.model'

/** What a valid refresh token identifies: its account, its session (`fam` claim) and itself (`jti` claim). */
export interface RefreshSession {
  user: User
  session: string
  tokenId: string
}

@Injectable()
export class AuthService {
  constructor(
    @Inject('JwtAccessTokenService')
    private readonly accessTokenService: JwtService,

    @Inject('JwtRefreshTokenService')
    private readonly refreshTokenService: JwtService,

    private readonly refreshSessions: RefreshSessions,

    private readonly logger: PinoLogger
  ) {
    logger.setContext(AuthService.name)
  }

  async generateAccessToken(user: User): Promise<string> {
    return this.accessTokenService.sign(
      {
        user: user.id
      },
      {
        subject: user.id
      }
    )
  }

  /** Starts a session, at login, and returns its first refresh token. */
  async startSession(user: User): Promise<string> {
    const session = randomUUID()
    const { token, tokenId, ttlMs } = this.signRefreshToken(user, session)

    await this.refreshSessions.start(session, tokenId, ttlMs)

    return token
  }

  /**
   * Replaces the refresh token presented with a new one, which it returns. It returns null, and revokes the session,
   * if the token presented had already been replaced: refresh tokens are single use.
   */
  async rotateSession({ user, session, tokenId }: RefreshSession): Promise<string | null> {
    const next = this.signRefreshToken(user, session)

    return (await this.refreshSessions.rotate(session, tokenId, next.tokenId, next.ttlMs)) ? next.token : null
  }

  /** Revokes the session of a refresh token, at logout. An invalid or expired token has nothing left to revoke. */
  async endSession(refreshToken?: string): Promise<void> {
    const payload = await this.refreshTokenService.verifyAsync(refreshToken ?? '').catch(() => undefined)

    if (payload?.fam) await this.refreshSessions.revoke(payload.fam)
  }

  private signRefreshToken(user: User, session: string): { token: string; tokenId: string; ttlMs: number } {
    const tokenId = randomUUID()
    const token = this.refreshTokenService.sign(
      {
        user: user.email,
        fam: session
      },
      {
        subject: user.id,
        jwtid: tokenId
      }
    )

    // The session lives as long as its latest token
    const { exp } = this.refreshTokenService.decode(token)

    return { token, tokenId, ttlMs: exp * 1000 - Date.now() }
  }
}
