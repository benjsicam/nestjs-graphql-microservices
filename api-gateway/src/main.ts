// Must come first: it starts OpenTelemetry before the libraries it traces are loaded
import './instrumentation'

import { networkInterfaces } from 'os'

import { NestFactory } from '@nestjs/core'
import { NestFastifyApplication } from '@nestjs/platform-fastify'
import { ConfigService } from '@nestjs/config'
import { Logger } from 'nestjs-pino'

import { AppModule } from './app.module'
import { createAdapter, setupApp } from './app.setup'
import { exitOnFatal, handleProcessErrors } from './logging/process-handlers'
import { ENV } from './commons/env.constants'

/** The address family of IPv6 interfaces, and the addresses that bind every interface. */
const IPV6_FAMILY = 'IPv6'
const ANY_IPV6 = '::'
const ANY_IPV4 = '0.0.0.0'

async function main() {
  // Nest's own startup lines go through the JSON logger too, once it exists
  const app = await setupApp(await NestFactory.create<NestFastifyApplication>(AppModule, createAdapter(), { bufferLogs: true }))
  const configService: ConfigService = app.get(ConfigService)

  app.useLogger(app.get(Logger))
  // SIGTERM (a rollout, a scale-down) stops taking requests and closes subscriptions and connections before exiting
  app.enableShutdownHooks()

  // Bind every interface: "::" also takes IPv4, so probes for "localhost" answer whether it resolves to ::1 or
  // 127.0.0.1, but where IPv6 is disabled it cannot be bound at all, so fall back to "0.0.0.0" there
  const hasIPv6 = Object.values(networkInterfaces()).some((addresses) => addresses?.some(({ family }) => family === IPV6_FAMILY))

  return app.listen(configService.get<number>(ENV.GRAPHQL_PORT), hasIPv6 ? ANY_IPV6 : ANY_IPV4)
}

handleProcessErrors()

main().catch(exitOnFatal('Failed to start'))
