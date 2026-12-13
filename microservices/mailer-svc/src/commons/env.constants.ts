/** The environment variables the service reads through ConfigService. */
export const ENV = {
  NODE_ENV: 'NODE_ENV',
  LOG_LEVEL: 'LOG_LEVEL',
  LOG_FORMAT: 'LOG_FORMAT',
  SMTP_HOST: 'SMTP_HOST',
  SMTP_PORT: 'SMTP_PORT',
  SMTP_SECURE: 'SMTP_SECURE',
  SMTP_USER: 'SMTP_USER',
  SMTP_PASS: 'SMTP_PASS',
  MAIL_FROM: 'MAIL_FROM'
} as const

/** The values of NODE_ENV that change how the service behaves. */
export const NODE_ENVS = {
  PRODUCTION: 'production',
  DEVELOPMENT: 'development'
} as const
