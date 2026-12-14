import { randomUUID } from 'crypto'

import { Injectable, Inject } from '@nestjs/common'
import { JwtService } from '@nestjs/jwt'

import { RefreshSessions } from './refresh-sessions'
import { TokenVersions } from './token-versions'

import { User } from '../users/user.model'
import { JWT_ACCESS_TOKEN_SERVICE, JWT_REFRESH_TOKEN_SERVICE } from './auth.constants'

/**
 * What a valid refresh token identifies: its account, its session (`fam` claim), itself (`jti` claim) and the
 * account's token version it was issued under (`ver` claim).
 */
export interface RefreshSession {
  user: User
  session: string
  tokenId: string
  version: number
}

/** The tokens of a new session. */
export interface SessionTokens {
  accessToken: string
  refreshToken: string
}

@Injectable()
export class AuthService {
  constructor(
    @Inject(JWT_ACCESS_TOKEN_SERVICE)
    private readonly accessTokenService: JwtService,

    @Inject(JWT_REFRESH_TOKEN_SERVICE)
    private readonly refreshTokenService: JwtService,

    private readonly refreshSessions: RefreshSessions,

    private readonly tokenVersions: TokenVersions
  ) {}

  /** Whether a token's version (its `ver` claim; tokens without one are version 0) is still the account's. */
  async isCurrentVersion(userId: string, version = 0): Promise<boolean> {
    return version === (await this.tokenVersions.current(userId))
  }

  generateAccessToken(user: User, version: number): string {
    return this.accessTokenService.sign(
      {
        user: user.id,
        ver: version
      },
      {
        subject: user.id
      }
    )
  }

  /**
   * Starts a session, at login, and returns its tokens: under `version`, the account's token version read before its
   * password was checked, so that a password reset that changes the password meanwhile, and then revokes, revokes
   * this session too.
   */
  async startSession(user: User, version?: number): Promise<SessionTokens> {
    return this.startSessionAt(user, version ?? (await this.tokenVersions.current(user.id)))
  }

  /** The account's current token version, which startSession can start a session under. */
  async tokenVersion(userId: string): Promise<number> {
    return this.tokenVersions.current(userId)
  }

  /**
   * Revokes every session of the account, and its access tokens, and starts a new session for the caller, so that a
   * change of email or password signs out every other device (and anyone holding a stolen token) but not the one that made it.
   */
  async revokeAllSessions(user: User): Promise<SessionTokens> {
    return this.startSessionAt(user, await this.tokenVersions.revokeAll(user.id))
  }

  /** Revokes every session of the account, and its access tokens, as after a password reset: no one stays signed in. */
  async revokeSessions(userId: string): Promise<void> {
    await this.tokenVersions.revokeAll(userId)
  }

  /**
   * Replaces the refresh token presented with a new one, which it returns. It returns null, and revokes the session,
   * if the token presented had already been replaced: refresh tokens are single use.
   */
  async rotateSession({ user, session, tokenId, version }: RefreshSession): Promise<SessionTokens | null> {
    // Under the version the token was checked against, so that a revocation in between still revokes the new token
    const next = this.signRefreshToken(user, session, version)

    if (!(await this.refreshSessions.rotate(session, tokenId, next.tokenId, next.ttlMs))) return null

    return { accessToken: this.generateAccessToken(user, version), refreshToken: next.token }
  }

  /** Revokes the session of a refresh token, at logout. An invalid or expired token has nothing left to revoke. */
  async endSession(refreshToken?: string): Promise<void> {
    const payload = await this.refreshTokenService.verifyAsync(refreshToken ?? '').catch(() => undefined)

    if (payload?.fam) await this.refreshSessions.revoke(payload.fam)
  }

  private async startSessionAt(user: User, version: number): Promise<SessionTokens> {
    const session = randomUUID()
    const { token, tokenId, ttlMs } = this.signRefreshToken(user, session, version)

    await this.refreshSessions.start(session, tokenId, ttlMs)

    return { accessToken: this.generateAccessToken(user, version), refreshToken: token }
  }

  private signRefreshToken(user: User, session: string, version: number): { token: string; tokenId: string; ttlMs: number } {
    const tokenId = randomUUID()
    const token = this.refreshTokenService.sign(
      // No email or other personal data: the token is only the account's id (the subject), its session and version
      {
        fam: session,
        ver: version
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
