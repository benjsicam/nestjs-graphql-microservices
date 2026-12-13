import { Module } from '@nestjs/common'
import { ConfigModule, ConfigService } from '@nestjs/config'
import { MailerModule as MailModule } from '@nestjs-modules/mailer'
import { PugAdapter } from '@nestjs-modules/mailer/dist/adapters/pug.adapter'

import { HealthModule } from './health/health.module'
import { LoggingModule } from './logging/logging.module'
import { MailerModule } from './mailer/mailer.module'

@Module({
  imports: [
    ConfigModule.forRoot(),
    LoggingModule,
    MailModule.forRootAsync({
      imports: [ConfigModule],
      useFactory: async (configService: ConfigService) => ({
        transport: {
          host: configService.get<string>('SMTP_HOST'),
          port: configService.get<number>('SMTP_PORT'),
          secure: configService.get<string>('SMTP_SECURE') === 'true',
          auth: {
            user: configService.get<string>('SMTP_USER'),
            pass: configService.get<string>('SMTP_PASS')
          }
        },
        defaults: {
          from: '"No Reply" <no-reply@localhost>'
        },
        template: {
          dir: __dirname + '/templates',
          adapter: new PugAdapter(),
          options: {
            strict: true
          }
        }
      }),
      inject: [ConfigService]
    }),
    HealthModule,
    MailerModule
  ]
})
export class AppModule {}
