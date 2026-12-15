// Must come first: it starts OpenTelemetry before the libraries it traces are loaded
import './instrumentation'

import { join } from 'path'

import { NestFactory } from '@nestjs/core'
import { Transport, MicroserviceOptions } from '@nestjs/microservices'
import { Logger } from 'nestjs-pino'

import { AppModule } from './app.module'
import { exitOnFatal, handleProcessErrors } from './logging/process-handlers'
import { COMMENT_PACKAGE } from './comments/comments.constants'
import { HEALTH_PACKAGE } from './health/health.constants'

async function main() {
  const app = await NestFactory.createMicroservice<MicroserviceOptions>(AppModule, {
    transport: Transport.GRPC,
    options: {
      url: `${process.env.GRPC_HOST}:${process.env.GRPC_PORT}`,
      package: [COMMENT_PACKAGE, HEALTH_PACKAGE],
      protoPath: [join(__dirname, './_proto/comment.proto'), join(__dirname, './_proto/health.proto')],
      loader: {
        keepCase: true,
        enums: String,
        oneofs: true,
        arrays: true
      }
    },
    // Nest's own startup lines go through the JSON logger too, once it exists
    bufferLogs: true
  })

  app.useLogger(app.get(Logger))
  // SIGTERM (a rollout, a scale-down) closes the gRPC server and the database connections before the process exits
  app.enableShutdownHooks()

  return app.listen()
}

handleProcessErrors()

main().catch(exitOnFatal('Failed to start'))
