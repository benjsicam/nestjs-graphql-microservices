import { Module } from '@nestjs/common'
import { ConfigModule, ConfigService } from '@nestjs/config'
import { GraphQLModule } from '@nestjs/graphql'
import { YogaDriverConfig } from '@graphql-yoga/nestjs'
import { useCSRFPrevention } from '@graphql-yoga/plugin-csrf-prevention'

import { LoggerModule } from 'nestjs-pino'

import { AuthModule } from './auth/auth.module'
import { CommentsModule } from './comments/comments.module'
import { HealthModule } from './health/health.module'
import { PostsModule } from './posts/posts.module'
import { UsersModule } from './users/users.module'

import { GraphiQLController } from './graphql/graphiql.controller'
import { YogaWebSocketDriver } from './graphql/yoga.driver'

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
    GraphQLModule.forRoot<YogaDriverConfig<'fastify'>>({
      driver: YogaWebSocketDriver,
      path: '/',
      // Code first: the schema is built in memory from the decorated classes and resolvers.
      // graphql/schema.spec.ts keeps a printed copy of it under test.
      autoSchemaFile: true,
      // GraphiQL is served on /graphiql by GraphiQLController, and the API's path answers only GraphQL requests
      graphiql: false,
      landingPage: false,
      // CORS is the application's (main.ts), not Yoga's, whose default allows any origin with credentials
      cors: false,
      // Resolver errors reach clients with their message, as they did before Yoga, which masks them by default
      maskedErrors: false,
      plugins: [
        // Refuses requests a browser could send cross-site without a CORS preflight: a GraphQL request must be JSON
        // or carry one of these headers. The names Apollo Server and Mercurius used are kept for existing clients.
        useCSRFPrevention({
          requestHeaders: ['x-graphql-yoga-csrf', 'apollo-require-preflight', 'x-apollo-operation-name', 'mercurius-require-preflight', 'x-mercurius-operation-name']
        })
      ],
      // Guards read `req`, and the auth resolver sets cookies on `res`, the Fastify reply.
      // Over WebSocket, `req` is the upgrade request and there is no reply.
      context: ({ req, reply }) => ({ req, res: reply })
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
