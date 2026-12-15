import { IncomingMessage, ServerResponse } from 'node:http'
import { hostname } from 'node:os'

import { LoggerOptions, stdTimeFunctions } from 'pino'
import { Options } from 'pino-http'

import { currentRequestId } from './request-context'
import { currentTraceFields } from './trace-context'
import { NODE_ENVS } from '../commons/env.constants'
import { LIVENESS_PATH, READINESS_PATH } from '../health/health.constants'

/** The name of the service, in every log line. */
export const SERVICE_NAME = 'api-gateway'

/** Paths whose requests are not logged: the probes call them every few seconds. */
export const UNLOGGED_PATHS = [`/${LIVENESS_PATH}`, `/${READINESS_PATH}`]

const LEVELS = ['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']

/**
 * Values that must never reach the logs, wherever they appear in a logged object: passwords and their hashes,
 * tokens, and the credentials of HTTP requests.
 */
export const REDACTED_PATHS = [
  'password',
  '*.password',
  'currentPassword',
  '*.currentPassword',
  'newPassword',
  '*.newPassword',
  'confirmPassword',
  '*.confirmPassword',
  '*.accessToken',
  '*.refreshToken',
  '*.token',
  '*.headers.authorization',
  '*.headers.cookie',
  '*.headers["set-cookie"]'
]

export type Env = Record<string, string | undefined>

/** LOG_LEVEL, if it is one of pino's levels, or "info". */
export const logLevel = (env: Env): string => {
  const level = env.LOG_LEVEL?.trim().toLowerCase()

  return level && LEVELS.includes(level) ? level : 'info'
}

/** Human-readable logs for a developer's terminal (LOG_FORMAT=pretty, the default in development); JSON otherwise. */
export const isPretty = (env: Env): boolean => (env.LOG_FORMAT ? env.LOG_FORMAT === 'pretty' : env.NODE_ENV === NODE_ENVS.DEVELOPMENT)

/**
 * The options of the service's logger: one JSON object per line on stdout, for the platform to collect, with the
 * level as a word, an ISO timestamp, the service's name, the id of the request being handled, and the trace and span
 * it is logged in (trace_id, span_id, trace_flags; see tracing.ts).
 */
export const loggerOptions = (env: Env): LoggerOptions => ({
  level: logLevel(env),
  base: { service: SERVICE_NAME, hostname: hostname(), pid: process.pid },
  timestamp: stdTimeFunctions.isoTime,
  redact: { paths: REDACTED_PATHS, censor: '[Redacted]' },
  // The request id, unless the logger has it already (a child bound to the request)
  mixin: (_object, _level, logger) => {
    const requestId = currentRequestId()

    return { ...(requestId && !('requestId' in logger.bindings()) ? { requestId } : {}), ...currentTraceFields() }
  },
  ...(isPretty(env)
    ? { transport: { target: 'pino-pretty', options: { singleLine: true } } }
    : // pino-pretty reads levels as numbers, so only JSON gets them as words
      { formatters: { level: (label: string) => ({ level: label }) } })
})

/** A URL's path, without its query string. */
export const pathOf = (url = ''): string => url.split('?')[0]

/**
 * The options of the HTTP request logs (pino-http): one line per request once it is answered, at "warn" for a client
 * error and "error" for a server error, and every line logged while handling it carries its id (see createAdapter).
 * A request is logged without its query string, headers or body, which may hold personal data or credentials.
 */
export const httpLoggerOptions = (env: Env): Options<IncomingMessage, ServerResponse> => ({
  ...(loggerOptions(env) as Options<IncomingMessage, ServerResponse>),
  quietReqLogger: true,
  customAttributeKeys: { reqId: 'requestId', responseTime: 'durationMs' },
  // originalUrl: the middleware sees the URL relative to the path it is mounted on
  autoLogging: { ignore: (req) => UNLOGGED_PATHS.includes(pathOf((req as IncomingMessage & { originalUrl?: string }).originalUrl ?? req.url)) },
  customLogLevel: (_req, res, error) => (error || res.statusCode >= 500 ? 'error' : res.statusCode >= 400 ? 'warn' : 'info'),
  serializers: {
    // The client's address as the gateway takes it (see TRUST_PROXY), which is not the proxy's in front of it
    req: (req) => ({ method: req.method, url: pathOf(req.url), remoteAddress: req.raw?.clientIp ?? req.remoteAddress, userAgent: req.headers['user-agent'] }),
    res: (res) => ({ statusCode: res.statusCode })
  }
})
