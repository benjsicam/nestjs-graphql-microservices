import { PassportStrategy } from '@nestjs/passport'
import { ConfigService } from '@nestjs/config'
import { Injectable, OnModuleInit, Inject } from '@nestjs/common'
import { lastValueFrom } from 'rxjs'
import { ClientGrpcProxy } from '@nestjs/microservices'

import { PinoLogger } from 'nestjs-pino'
import { get } from 'lodash'
import { Strategy, ExtractJwt } from 'passport-jwt'

import { AuthService } from './auth.service'

import { IUsersService } from '../users/users.interface'
import { User } from '../users/user.model'

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy, 'jwt') implements OnModuleInit {
  constructor(
    @Inject('UsersServiceClient')
    private readonly usersServiceClient: ClientGrpcProxy,

    private readonly configService: ConfigService,

    private readonly authService: AuthService,

    private readonly logger: PinoLogger
  ) {
    super({
      secretOrKey: configService.get<string>('JWT_ACCESSTOKEN_SECRET'),
      issuer: configService.get<string>('JWT_ISSUER'),
      audience: configService.get<string>('JWT_AUDIENCE'),
      algorithms: ['HS256'],
      jwtFromRequest: ExtractJwt.fromExtractors([(req) => get(req, 'cookies.access-token')])
    })

    logger.setContext(JwtStrategy.name)
  }

  private usersService: IUsersService

  onModuleInit(): void {
    this.usersService = this.usersServiceClient.getService<IUsersService>('UsersService')
  }

  // A token of a revoked version (see TokenVersions), or of an account that no longer exists, is refused (401) like an
  // invalid one
  async validate(payload: any): Promise<User | null> {
    if (!(await this.authService.isCurrentVersion(payload.sub, payload.ver))) return null

    return lastValueFrom(
      this.usersService.findUnique({
        id: payload.sub
      })
    ).catch(() => null)
  }
}
