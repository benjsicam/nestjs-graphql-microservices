import { join } from 'path'
import { Module, forwardRef } from '@nestjs/common'
import { ConfigModule, ConfigService } from '@nestjs/config'
import { ClientProxyFactory, Transport, ClientGrpcProxy } from '@nestjs/microservices'

import { CommentsTypeResolver } from './comments-type.resolver'
import { CommentsQueryResolver } from './comments-query.resolver'
import { CommentsMutationResolver } from './comments-mutation.resolver'
import { CommentsSubscriptionResolver } from './comments-subscription.resolver'

import { UtilsModule } from '../utils/utils.module'
import { grpcChannelOptions } from '../grpc/client-options'
import { LoadersModule } from '../loaders/loaders.module'
import { PostsModule } from '../posts/posts.module'
import { CommonsModule } from '../commons/commons.module'
import { ENV } from '../commons/env.constants'
import { COMMENTS_SERVICE_CLIENT, COMMENT_PACKAGE } from './comments.constants'

@Module({
  imports: [ConfigModule, CommonsModule, UtilsModule, forwardRef(() => LoadersModule), forwardRef(() => PostsModule)],
  providers: [
    CommentsTypeResolver,
    CommentsQueryResolver,
    CommentsMutationResolver,
    CommentsSubscriptionResolver,
    {
      provide: COMMENTS_SERVICE_CLIENT,
      useFactory: (configService: ConfigService): ClientGrpcProxy => {
        return ClientProxyFactory.create({
          transport: Transport.GRPC,
          options: {
            url: configService.get<string>(ENV.COMMENTS_SVC_URL),
            package: COMMENT_PACKAGE,
            protoPath: join(__dirname, '../_proto/comment.proto'),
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
  exports: [COMMENTS_SERVICE_CLIENT]
})
export class CommentsModule {}
