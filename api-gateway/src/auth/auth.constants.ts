/** The injection tokens of the JwtService that signs access tokens and the one that signs refresh tokens. */
export const JWT_ACCESS_TOKEN_SERVICE = 'JwtAccessTokenService'
export const JWT_REFRESH_TOKEN_SERVICE = 'JwtRefreshTokenService'

/** The Passport strategies that read the access token and the refresh token. */
export const JWT_STRATEGY = 'jwt'
export const JWT_REFRESH_STRATEGY = 'jwt-refresh'

/** The algorithm tokens are signed with. */
export const JWT_ALGORITHM = 'HS256'

/** How long an access token lasts, in seconds, and its cookie with it. */
export const ACCESS_TOKEN_TTL_SECONDS = 30 * 60

/**
 * How long a refresh token lasts, in seconds, and its cookie with it: two days, so that a session survives two days
 * without a visit, each refresh starting the two days again, while an access token stays short-lived.
 */
export const REFRESH_TOKEN_TTL_SECONDS = 48 * 60 * 60

/** The cookies that carry the tokens. */
export const ACCESS_TOKEN_COOKIE = 'access-token'
export const REFRESH_TOKEN_COOKIE = 'refresh-token'
export const COOKIE_PATH = '/'

/** The prefixes of the Redis keys of the auth state (after the gateway's own prefix, see redis.module.ts). */
export const TOKEN_VERSION_KEY_PREFIX = 'token-version'
export const REFRESH_SESSION_KEY_PREFIX = 'refresh'
export const PASSWORD_RESET_KEY_PREFIX = 'password-reset'
export const RATE_LIMIT_KEY_PREFIX = 'ratelimit'
