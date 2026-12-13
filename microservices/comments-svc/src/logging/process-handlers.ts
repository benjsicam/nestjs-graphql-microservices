import { PinoLogger } from 'nestjs-pino'
import pino, { Logger } from 'pino'

import { loggerOptions } from './logger.options'

// The application's logger once it is up, or one of the same configuration before that
const fatalLogger = (): Logger => PinoLogger.root ?? pino(loggerOptions(process.env))

/**
 * Logs an error the process cannot recover from, and exits with 1 once the line is written, so that the
 * orchestrator restarts the service and the reason is in its logs.
 */
export const exitOnFatal =
  (message: string, exit: (code: number) => void = (code) => process.exit(code)) =>
  (error: unknown): void => {
    const logger = fatalLogger()

    logger.fatal({ err: error }, message)
    logger.flush(() => exit(1))
  }

/**
 * Errors nothing handled leave the process in an unknown state: they are logged, and the process exits instead of
 * carrying on.
 */
export const handleProcessErrors = (exit?: (code: number) => void): void => {
  process.once('unhandledRejection', exitOnFatal('Unhandled promise rejection', exit))
  process.once('uncaughtException', exitOnFatal('Uncaught exception', exit))
}
