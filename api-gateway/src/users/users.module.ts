import { join } from 'path'
import { Module, forwardRef } from '@nestjs/common'
import { ConfigModule, ConfigService } from '@nestjs/config'
import { ClientProxyFactory, Transport, ClientGrpcProxy } from '@nestjs/microservices'

import { UsersTypeResolver } from './users-type.resolver'
import { UsersQueryResolver } from './users-query.resolver'
import { UsersMutationResolver } from './users-mutation.resolver'

import { UtilsModule } from '../utils/utils.module'
import { grpcChannelOptions } from '../grpc/client-options'
import { AuthModule } from '../auth/auth.module'
import { MailerModule } from '../mailer/mailer.module'
import { LoadersModule } from '../loaders/loaders.module'
import { PostsModule } from '../posts/posts.module'
import { CommentsModule } from '../comments/comments.module'
import { ENV } from '../commons/env.constants'
import { USERS_SERVICE_CLIENT, USER_PACKAGE } from './users.constants'

@Module({
  imports: [ConfigModule, UtilsModule, MailerModule, forwardRef(() => AuthModule), forwardRef(() => LoadersModule), forwardRef(() => PostsModule), forwardRef(() => CommentsModule)],
  providers: [
    UsersTypeResolver,
    UsersQueryResolver,
    UsersMutationResolver,
    {
      provide: USERS_SERVICE_CLIENT,
      useFactory: (configService: ConfigService): ClientGrpcProxy => {
        return ClientProxyFactory.create({
          transport: Transport.GRPC,
          options: {
            url: configService.get<string>(ENV.USERS_SVC_URL),
            package: USER_PACKAGE,
            protoPath: join(__dirname, '../_proto/user.proto'),
            loader: {
              keepCase: true,
              enums: String,
              oneofs: true,
              arrays: true
            },
            channelOptions: grpcChannelOptions(configService.get<string>(ENV.GRPC_TIMEOUT_MS))
          }
        })
      },
      inject: [ConfigService]
    }
  ],
  exports: [USERS_SERVICE_CLIENT]
})
export class UsersModule {}
