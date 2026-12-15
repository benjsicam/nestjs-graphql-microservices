import { Module } from '@nestjs/common'
import { ConfigModule, ConfigService } from '@nestjs/config'
import { GraphQLModule } from '@nestjs/graphql'
import { blockFieldSuggestionsPlugin } from '@escape.tech/graphql-armor-block-field-suggestions'
import { useCSRFPrevention } from '@graphql-yoga/plugin-csrf-prevention'
import { useDisableIntrospection } from '@graphql-yoga/plugin-disable-introspection'

import { AuthModule } from './auth/auth.module'
import { CommentsModule } from './comments/comments.module'
import { HealthModule } from './health/health.module'
import { LoggingModule } from './logging/logging.module'
import { PostsModule } from './posts/posts.module'
import { TracingModule } from './tracing/tracing.module'
import { UsersModule } from './users/users.module'

import { maskError } from './graphql/errors'
import { GraphiQLController } from './graphql/graphiql.controller'
import { limitPlugins } from './graphql/limits'
import { useOperationTracing } from './graphql/operation-tracing'
import { CSRF_HEADER, corsOptions, parseOrigins } from './graphql/security'
import { yogaLogger } from './graphql/yoga-logger'
import { YogaWebSocketDriver, YogaWebSocketDriverConfig } from './graphql/yoga.driver'
import { ENV, NODE_ENVS } from './commons/env.constants'

@Module({
  imports: [
    ConfigModule.forRoot(),
    LoggingModule,
    TracingModule,
    GraphQLModule.forRootAsync<YogaWebSocketDriverConfig>({
      driver: YogaWebSocketDriver,
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (configService: ConfigService): YogaWebSocketDriverConfig => {
        const production = configService.get<string>(ENV.NODE_ENV) === NODE_ENVS.PRODUCTION
        const allowedOrigins = parseOrigins(configService.get<string>(ENV.CORS_ORIGINS))

        return {
          path: '/',
          // Code first: the schema is built in memory from the decorated classes and resolvers
          autoSchemaFile: true,
          // GraphQL requests only: GraphiQL is on /graphiql (GraphiQLController), and there are no file uploads
          graphiql: false,
          landingPage: false,
          multipart: false,
          // Credentialed CORS for the allowed origins only
          cors: corsOptions(allowedOrigins),
          // Origins allowed to open subscriptions
          allowedOrigins,
          maskedErrors: { maskError },
          // Through the application's logger, as JSON, with the request id
          logging: yogaLogger({
            LOG_LEVEL: configService.get<string>(ENV.LOG_LEVEL)
          }),
          plugins: [
            // A span for each operation, the parent of the calls it makes
            useOperationTracing(),
            // A request must be JSON or carry the CSRF header, which a cross-site page cannot send without passing CORS
            useCSRFPrevention({ requestHeaders: [CSRF_HEADER] }),
            ...limitPlugins(),
            // In production, the schema is not discoverable: no introspection, no "Did you mean" in errors
            ...(production ? [useDisableIntrospection(), blockFieldSuggestionsPlugin()] : [])
          ],
          // Guards read `req`, and the auth resolver sets cookies on `res`, the Fastify reply.
          // Over WebSocket, `req` is the handshake request and there is no reply.
          context: ({ req, reply }) => ({ req, res: reply })
        }
      }
    }),
    HealthModule,
    AuthModule,
    UsersModule,
    PostsModule,
    CommentsModule
  ],
  controllers: [GraphiQLController]
})
export class AppModule {}
