import { Module } from '@nestjs/common'
import { ConfigModule, ConfigService } from '@nestjs/config'
import { GraphQLModule } from '@nestjs/graphql'
import { MercuriusDriver, MercuriusDriverConfig } from '@nestjs/mercurius'
import { FastifyReply, FastifyRequest } from 'fastify'

import { LoggerModule } from 'nestjs-pino'

import { AuthModule } from './auth/auth.module'
import { CommentsModule } from './comments/comments.module'
import { HealthModule } from './health/health.module'
import { PostsModule } from './posts/posts.module'
import { UsersModule } from './users/users.module'

import { csrfPrevention } from './graphql/csrf-prevention'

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
    GraphQLModule.forRoot<MercuriusDriverConfig>({
      driver: MercuriusDriver,
      path: '/',
      // Code first: the schema is built in memory from the decorated classes and resolvers.
      // graphql/schema.spec.ts keeps a printed copy of it under test.
      autoSchemaFile: true,
      // graphql-transport-ws (the graphql-ws protocol) on the same path, with resolvers returning the Redis
      // pub/sub's async iterators
      subscription: true,
      // GraphiQL on /graphiql. The sample operations are in graphql/examples.graphql.
      graphiql: true,
      // Refuses requests a browser could send cross-site without a CORS preflight, as Apollo Server did
      additionalRouteOptions: { preHandler: csrfPrevention },
      // Mercurius passes the Fastify request and reply. Guards read `req`, and the auth resolver sets cookies on `res`.
      context: (req: FastifyRequest, res: FastifyReply) => ({ req, res })
    }),
    HealthModule,
    AuthModule,
    UsersModule,
    PostsModule,
    CommentsModule
  ]
})
export class AppModule {}
