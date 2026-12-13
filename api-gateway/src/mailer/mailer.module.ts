import { join } from 'path'

import { Module } from '@nestjs/common'
import { ConfigModule, ConfigService } from '@nestjs/config'
import { ClientGrpcProxy, ClientProxyFactory, Transport } from '@nestjs/microservices'

import { grpcChannelOptions } from '../grpc/client-options'
import { Mailer } from './mailer'
import { ENV } from '../commons/env.constants'
import { MAILER_SERVICE_CLIENT, MAILER_PACKAGE } from './mailer.constants'

@Module({
  imports: [ConfigModule],
  providers: [
    Mailer,
    {
      provide: MAILER_SERVICE_CLIENT,
      useFactory: (configService: ConfigService): ClientGrpcProxy =>
        ClientProxyFactory.create({
          transport: Transport.GRPC,
          options: {
            url: configService.get<string>(ENV.MAILER_SVC_URL),
            package: MAILER_PACKAGE,
            protoPath: join(__dirname, '../_proto/mailer.proto'),
            loader: {
              keepCase: true,
              enums: String,
              oneofs: true,
              arrays: true
            },
            channelOptions: grpcChannelOptions(configService.get<string>(ENV.GRPC_TIMEOUT_MS))
          }
        }),
      inject: [ConfigService]
    }
  ],
  exports: [Mailer]
})
export class MailerModule {}
