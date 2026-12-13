import { Module } from '@nestjs/common'
import { ConfigModule, ConfigService } from '@nestjs/config'
import { GraphQLModule } from '@nestjs/graphql'
import { blockFieldSuggestionsPlugin } from '@escape.tech/graphql-armor-block-field-suggestions'
import { useCSRFPrevention } from '@graphql-yoga/plugin-csrf-prevention'
import { useDisableIntrospection } from '@graphql-yoga/plugin-disable-introspection'

import { LoggerModule } from 'nestjs-pino'

import { AuthModule } from './auth/auth.module'
import { CommentsModule } from './comments/comments.module'
import { HealthModule } from './health/health.module'
import { PostsModule } from './posts/posts.module'
import { UsersModule } from './users/users.module'

import { maskError } from './graphql/errors'
import { GraphiQLController } from './graphql/graphiql.controller'
import { limitPlugins } from './graphql/limits'
import { CSRF_HEADER, corsOptions, parseOrigins } from './graphql/security'
import { YogaWebSocketDriver, YogaWebSocketDriverConfig } from './graphql/yoga.driver'

@Module({
  imports: [
    ConfigModule.forRoot(),
    LoggerModule.forRootAsync({
      imports: [ConfigModule],
      useFactory: async (configService: ConfigService) => ({
        pinoHttp: {
          transport: configService.get<string>('NODE_ENV') !== 'production' ? { target: 'pino-pretty' } : undefined
        }
      }),
      inject: [ConfigService]
    }),
    GraphQLModule.forRootAsync<YogaWebSocketDriverConfig>({
      driver: YogaWebSocketDriver,
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (configService: ConfigService): YogaWebSocketDriverConfig => {
        const production = configService.get<string>('NODE_ENV') === 'production'
        const allowedOrigins = parseOrigins(configService.get<string>('CORS_ORIGINS'))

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
          plugins: [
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
