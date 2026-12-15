import { join } from 'path'
import { Module } from '@nestjs/common'
import { ConfigModule, ConfigService } from '@nestjs/config'
import { ClientGrpcProxy, ClientProxyFactory, Transport } from '@nestjs/microservices'

import { HEALTH_PACKAGE } from './health.constants'
import { HEALTH_CLIENTS, HealthController } from './health.controller'
import { ENV } from '../commons/env.constants'

const BACKENDS: Record<string, string> = {
  users: ENV.USERS_SVC_URL,
  posts: ENV.POSTS_SVC_URL,
  comments: ENV.COMMENTS_SVC_URL,
  mailer: ENV.MAILER_SVC_URL
}

@Module({
  imports: [ConfigModule],
  controllers: [HealthController],
  providers: [
    {
      provide: HEALTH_CLIENTS,
      inject: [ConfigService],
      useFactory: (configService: ConfigService): Record<string, ClientGrpcProxy> =>
        Object.fromEntries(
          Object.entries(BACKENDS)
            .filter(([, variable]) => configService.get<string>(variable))
            .map(([name, variable]) => [
              name,
              ClientProxyFactory.create({
                transport: Transport.GRPC,
                options: {
                  url: configService.get<string>(variable),
                  package: HEALTH_PACKAGE,
                  protoPath: join(__dirname, '../_proto/health.proto'),
                  loader: { keepCase: true, enums: String }
                }
              }) as ClientGrpcProxy
            ])
        )
    }
  ]
})
export class HealthModule {}
