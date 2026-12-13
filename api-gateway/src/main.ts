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

  // Fastify listens on localhost only unless told otherwise; bind every interface as Express did
  return app.listen(configService.get<number>('GRAPHQL_PORT'), '0.0.0.0')
}

main()
