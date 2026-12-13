import { networkInterfaces } from 'os'

import { NestFactory } from '@nestjs/core'
import { NestFastifyApplication, FastifyAdapter } from '@nestjs/platform-fastify'
import { ConfigService } from '@nestjs/config'
import { Logger } from 'nestjs-pino'

import { AppModule } from './app.module'
import { setupApp } from './app.setup'

async function main() {
  const app = await setupApp(await NestFactory.create<NestFastifyApplication>(AppModule, new FastifyAdapter()))
  const configService: ConfigService = app.get(ConfigService)

  app.useLogger(app.get(Logger))
  app.enableShutdownHooks()

  // Bind every interface: "::" also takes IPv4, so probes for "localhost" answer whether it resolves to ::1 or
  // 127.0.0.1, but where IPv6 is disabled it cannot be bound at all, so fall back to "0.0.0.0" there
  const hasIPv6 = Object.values(networkInterfaces()).some((addresses) => addresses?.some(({ family }) => family === 'IPv6'))

  return app.listen(configService.get<number>('GRAPHQL_PORT'), hasIPv6 ? '::' : '0.0.0.0')
}

main()
