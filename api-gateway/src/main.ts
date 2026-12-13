import { networkInterfaces } from 'os'

import { NestFactory } from '@nestjs/core'
import { NestFastifyApplication, FastifyAdapter } from '@nestjs/platform-fastify'
import { Logger } from 'nestjs-pino'

import { fastifyCookie } from '@fastify/cookie'

import { AppModule } from './app.module'
import { ConfigService } from '@nestjs/config'

async function main() {
  const app: NestFastifyApplication = await NestFactory.create<NestFastifyApplication>(AppModule, new FastifyAdapter())
  const configService: ConfigService = app.get(ConfigService)

  // Same CORS policy as the cors middleware gave the Express app, whose default methods @fastify/cors narrows
  app.enableCors({
    origin: '*',
    methods: 'GET,HEAD,PUT,PATCH,POST,DELETE',
    credentials: true
  })
  await app.register(fastifyCookie)

  app.useLogger(app.get(Logger))
  app.enableShutdownHooks()

  // Fastify listens on localhost only unless told otherwise. Bind every interface, as Express did: "::" also takes
  // IPv4, so probes for "localhost" answer whether it resolves to ::1 or 127.0.0.1, but where IPv6 is disabled it
  // cannot be bound at all, so fall back to "0.0.0.0" there (Node makes the same choice when no host is given)
  const hasIPv6 = Object.values(networkInterfaces()).some((addresses) => addresses?.some(({ family }) => family === 'IPv6'))

  return app.listen(configService.get<number>('GRAPHQL_PORT'), hasIPv6 ? '::' : '0.0.0.0')
}

main()
