import { PassportStrategy } from '@nestjs/passport'
import { ConfigService } from '@nestjs/config'
import { Injectable, OnModuleInit, Inject } from '@nestjs/common'
import { lastValueFrom } from 'rxjs'
import { ClientGrpcProxy } from '@nestjs/microservices'

import { get } from 'lodash'
import { Strategy, ExtractJwt } from 'passport-jwt'

import { AuthService } from './auth.service'

import { ifNotFound } from '../graphql/errors'
import { IUsersService } from '../users/users.interface'
import { User } from '../users/user.model'
import { ENV } from '../commons/env.constants'
import { USERS_SERVICE_CLIENT, USERS_SERVICE } from '../users/users.constants'
import { JWT_STRATEGY, JWT_ALGORITHM, ACCESS_TOKEN_COOKIE } from './auth.constants'

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy, JWT_STRATEGY) implements OnModuleInit {
  constructor(
    @Inject(USERS_SERVICE_CLIENT)
    private readonly usersServiceClient: ClientGrpcProxy,

    private readonly configService: ConfigService,

    private readonly authService: AuthService
  ) {
    super({
      secretOrKey: configService.get<string>(ENV.JWT_ACCESSTOKEN_SECRET),
      issuer: configService.get<string>(ENV.JWT_ISSUER),
      audience: configService.get<string>(ENV.JWT_AUDIENCE),
      algorithms: [JWT_ALGORITHM],
      jwtFromRequest: ExtractJwt.fromExtractors([(req) => get(req, ['cookies', ACCESS_TOKEN_COOKIE])])
    })
  }

  private usersService: IUsersService

  onModuleInit(): void {
    this.usersService = this.usersServiceClient.getService<IUsersService>(USERS_SERVICE)
  }

  // A token of a revoked version (see TokenVersions), or of an account that no longer exists, is refused (401) like an
  // invalid one
  async validate(payload: any): Promise<User | null> {
    if (!(await this.authService.isCurrentVersion(payload.sub, payload.ver))) return null

    return lastValueFrom(
      this.usersService.findUnique({
        id: payload.sub
      })
    ).catch(ifNotFound(null))
  }
}
