import { Module } from '@nestjs/common'
import { ConfigModule, ConfigService } from '@nestjs/config'
import { GraphQLModule } from '@nestjs/graphql'
import { ApolloDriver, ApolloDriverConfig } from '@nestjs/apollo'
import { ApolloServerPluginLandingPageLocalDefault } from '@apollo/server/plugin/landingPage/default'

import { LoggerModule, PinoLogger } from 'nestjs-pino'

import { DateTimeResolver, EmailAddressResolver, UnsignedIntResolver } from 'graphql-scalars'
import { GraphQLJSONObject } from 'graphql-type-json'

import { AuthModule } from './auth/auth.module'
import { CommentsModule } from './comments/comments.module'
import { PostsModule } from './posts/posts.module'
import { UsersModule } from './users/users.module'

import { playgroundQuery } from './graphql/playground-query'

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
    GraphQLModule.forRootAsync<ApolloDriverConfig>({
      driver: ApolloDriver,
      imports: [ConfigModule, LoggerModule],
      useFactory: async (configService: ConfigService, logger: PinoLogger): Promise<ApolloDriverConfig> => ({
        path: '/',
        typePaths: ['./**/*.graphql'],
        resolvers: {
          DateTime: DateTimeResolver,
          EmailAddress: EmailAddressResolver,
          UnsignedInt: UnsignedIntResolver,
          JSONObject: GraphQLJSONObject
        },
        logger,
        includeStacktraceInErrorResponses: configService.get<string>('NODE_ENV') !== 'production',
        subscriptions: {
          'graphql-ws': {
            path: '/'
          }
        },
        playground: false,
        plugins: [
          ApolloServerPluginLandingPageLocalDefault({
            embed: true,
            includeCookies: true,
            document: playgroundQuery
          })
        ],
        context: ({ req, res }): any => ({ req, res })
      }),
      inject: [ConfigService, PinoLogger]
    }),
    AuthModule,
    UsersModule,
    PostsModule,
    CommentsModule
  ]
})
export class AppModule {}
