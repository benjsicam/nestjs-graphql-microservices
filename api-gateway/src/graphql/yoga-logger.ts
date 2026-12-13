import { Logger as YogaLogger } from 'graphql-yoga'
import { PinoLogger } from 'nestjs-pino'
import { Logger } from 'pino'

import { Env, logLevel } from '../logging/logger.options'

type YogaLevel = 'trace' | 'debug' | 'info' | 'warn' | 'error' | false

/**
 * Yoga's level for LOG_LEVEL. Yoga logs a summary of each request at "info", which repeats the HTTP request log, so
 * it only logs at "info" and below when LOG_LEVEL is "debug" or "trace".
 */
export const yogaLogLevel = (env: Env): YogaLevel => {
  const level = logLevel(env)

  if (level === 'silent') return false
  if (level === 'fatal') return 'error'

  return level === 'info' ? 'warn' : (level as YogaLevel)
}

/**
 * Yoga's logger, writing through the application's (see loggerOptions), so that its lines are JSON like the rest,
 * with the request id that Yoga adds to its attributes.
 *
 * Yoga logs each error it masks, but turns it into a plain object first, without its stack or the error it wraps:
 * maskError logs those errors itself, in full, so they are not logged twice.
 */
export const yogaLogger = (env: Env, logger: () => Logger = () => PinoLogger.root): YogaLogger =>
  new YogaLogger({
    level: yogaLogLevel(env),
    writers: [
      {
        write(level, attrs, msg) {
          if (level === 'error' && attrs && !Array.isArray(attrs) && 'err' in attrs) return

          logger()[level](attrs ?? {}, msg ?? undefined)
        }
      }
    ]
  })
