/** The environment variables the service reads through ConfigService. */
export const ENV = {
  NODE_ENV: 'NODE_ENV',
  LOG_LEVEL: 'LOG_LEVEL',
  LOG_FORMAT: 'LOG_FORMAT',
  REDIS_HOST: 'REDIS_HOST',
  REDIS_PORT: 'REDIS_PORT',
  REDIS_PASSWORD: 'REDIS_PASSWORD',
  CACHE_TTL_SECONDS: 'CACHE_TTL_SECONDS'
} as const

/** The values of NODE_ENV that change how the service behaves. */
export const NODE_ENVS = {
  PRODUCTION: 'production',
  DEVELOPMENT: 'development'
} as const
