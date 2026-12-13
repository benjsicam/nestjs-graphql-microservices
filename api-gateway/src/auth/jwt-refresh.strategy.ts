import { PassportStrategy } from '@nestjs/passport'
import { ConfigService } from '@nestjs/config'
import { Injectable, OnModuleInit, Inject } from '@nestjs/common'
import { lastValueFrom } from 'rxjs'
import { ClientGrpcProxy } from '@nestjs/microservices'

import { get } from 'lodash'
import { Strategy, ExtractJwt } from 'passport-jwt'

import { ifNotFound } from '../graphql/errors'
import { IUsersService } from '../users/users.interface'
import { AuthService, RefreshSession } from './auth.service'
import { ENV } from '../commons/env.constants'
import { USERS_SERVICE_CLIENT, USERS_SERVICE } from '../users/users.constants'
import { JWT_REFRESH_STRATEGY, JWT_ALGORITHM, REFRESH_TOKEN_COOKIE } from './auth.constants'

@Injectable()
export class JwtRefreshStrategy extends PassportStrategy(Strategy, JWT_REFRESH_STRATEGY) implements OnModuleInit {
  constructor(
    @Inject(USERS_SERVICE_CLIENT)
    private readonly usersServiceClient: ClientGrpcProxy,

    private readonly configService: ConfigService,

    private readonly authService: AuthService
  ) {
    super({
      secretOrKey: configService.get<string>(ENV.JWT_REFRESHTOKEN_SECRET),
      issuer: configService.get<string>(ENV.JWT_ISSUER),
      audience: configService.get<string>(ENV.JWT_AUDIENCE),
      algorithms: [JWT_ALGORITHM],
      jwtFromRequest: ExtractJwt.fromExtractors([(req) => get(req, ['cookies', REFRESH_TOKEN_COOKIE])])
    })
  }

  private usersService: IUsersService

  onModuleInit(): void {
    this.usersService = this.usersServiceClient.getService<IUsersService>(USERS_SERVICE)
  }

  // A token without a session (issued before sessions existed), of a revoked version (see TokenVersions), or of an
  // account that no longer exists, is refused (401) like an invalid one. Whether the token is still its session's
  // current one is checked when it is used.
  async validate(payload: any): Promise<RefreshSession | null> {
    if (!payload.fam || !payload.jti || !(await this.authService.isCurrentVersion(payload.sub, payload.ver))) return null

    const user = await lastValueFrom(
      this.usersService.findUnique({
        id: payload.sub
      })
    ).catch(ifNotFound(null))

    return user && { user, session: payload.fam, tokenId: payload.jti, version: payload.ver ?? 0 }
  }
}
