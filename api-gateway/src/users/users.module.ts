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
import { CommentsModule } from '../comments/comments.module'
import { PostsModule } from '../posts/posts.module'

@Module({
  imports: [ConfigModule, UtilsModule, MailerModule, forwardRef(() => AuthModule), forwardRef(() => CommentsModule), forwardRef(() => PostsModule)],
  providers: [
    UsersTypeResolver,
    UsersQueryResolver,
    UsersMutationResolver,
    {
      provide: 'UsersServiceClient',
      useFactory: (configService: ConfigService): ClientGrpcProxy => {
        return ClientProxyFactory.create({
          transport: Transport.GRPC,
          options: {
            url: configService.get<string>('USERS_SVC_URL'),
            package: 'user',
            protoPath: join(__dirname, '../_proto/user.proto'),
            loader: {
              keepCase: true,
              enums: String,
              oneofs: true,
              arrays: true
            },
            channelOptions: grpcChannelOptions(configService.get<string>('GRPC_TIMEOUT_MS'))
          }
        })
      },
      inject: [ConfigService]
    }
  ],
  exports: ['UsersServiceClient']
})
export class UsersModule {}
