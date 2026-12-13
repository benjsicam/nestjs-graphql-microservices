import { Injectable } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { FastifyReply } from 'fastify'

const ACCESS_TOKEN_MAX_AGE = 1.8e6
const REFRESH_TOKEN_MAX_AGE = 1.728e8

@Injectable()
export class AuthCookies {
  constructor(private readonly configService: ConfigService) {}

  set(res: FastifyReply, accessToken: string, refreshToken: string): void {
    this.setCookie(res, 'access-token', accessToken, ACCESS_TOKEN_MAX_AGE)
    this.setCookie(res, 'refresh-token', refreshToken, REFRESH_TOKEN_MAX_AGE)
  }

  clear(res: FastifyReply): void {
    this.setCookie(res, 'access-token', '', 0)
    this.setCookie(res, 'refresh-token', '', 0)
  }

  /**
   * Sets an auth cookie: HTTP only, so that scripts cannot read it; SameSite=Strict, so that browsers never send it
   * with a request from another site; and Secure in production, so that it only travels over HTTPS.
   * maxAge is in milliseconds.
   */
  private setCookie(res: FastifyReply, name: string, value: string, maxAge: number): void {
    res.setCookie(name, value, {
      httpOnly: true,
      path: '/',
      sameSite: 'strict',
      secure: this.configService.get<string>('NODE_ENV') === 'production',
      maxAge: Math.floor(maxAge / 1000),
      expires: new Date(Date.now() + maxAge)
    })
  }
}
