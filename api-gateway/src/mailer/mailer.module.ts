import { join } from 'path'

import { Module } from '@nestjs/common'
import { ConfigModule, ConfigService } from '@nestjs/config'
import { ClientGrpcProxy, ClientProxyFactory, Transport } from '@nestjs/microservices'

import { grpcChannelOptions } from '../grpc/client-options'
import { Mailer } from './mailer'

@Module({
  imports: [ConfigModule],
  providers: [
    Mailer,
    {
      provide: 'MailerServiceClient',
      useFactory: (configService: ConfigService): ClientGrpcProxy =>
        ClientProxyFactory.create({
          transport: Transport.GRPC,
          options: {
            url: configService.get<string>('MAILER_SVC_URL'),
            package: 'mailer',
            protoPath: join(__dirname, '../_proto/mailer.proto'),
            loader: {
              keepCase: true,
              enums: String,
              oneofs: true,
              arrays: true
            },
            channelOptions: grpcChannelOptions(configService.get<string>('GRPC_TIMEOUT_MS'))
          }
        }),
      inject: [ConfigService]
    }
  ],
  exports: [Mailer]
})
export class MailerModule {}
