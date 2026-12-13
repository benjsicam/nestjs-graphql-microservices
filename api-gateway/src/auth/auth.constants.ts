/** The injection tokens of the JwtService that signs access tokens and the one that signs refresh tokens. */
export const JWT_ACCESS_TOKEN_SERVICE = 'JwtAccessTokenService'
export const JWT_REFRESH_TOKEN_SERVICE = 'JwtRefreshTokenService'

/** The Passport strategies that read the access token and the refresh token. */
export const JWT_STRATEGY = 'jwt'
export const JWT_REFRESH_STRATEGY = 'jwt-refresh'

/** The algorithm tokens are signed with, and how long they last. */
export const JWT_ALGORITHM = 'HS256'
export const JWT_EXPIRES_IN = '30min'

/** The cookies that carry the tokens. */
export const ACCESS_TOKEN_COOKIE = 'access-token'
export const REFRESH_TOKEN_COOKIE = 'refresh-token'
export const COOKIE_PATH = '/'

/** The prefixes of the Redis keys of the auth state (after the gateway's own prefix, see redis.module.ts). */
export const TOKEN_VERSION_KEY_PREFIX = 'token-version'
export const REFRESH_SESSION_KEY_PREFIX = 'refresh'
export const PASSWORD_RESET_KEY_PREFIX = 'password-reset'
export const RATE_LIMIT_KEY_PREFIX = 'ratelimit'
