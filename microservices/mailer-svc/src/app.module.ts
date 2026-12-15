import { Module } from '@nestjs/common'
import { ConfigModule, ConfigService } from '@nestjs/config'
import { MailerModule as MailModule } from '@nestjs-modules/mailer'

import { HealthModule } from './health/health.module'
import { LoggingModule } from './logging/logging.module'
import { TracingModule } from './tracing/tracing.module'
import { MailerModule } from './mailer/mailer.module'
import { mailOptions } from './mail.options'
import { ENV } from './commons/env.constants'

@Module({
  imports: [
    ConfigModule.forRoot(),
    LoggingModule,
    TracingModule,
    MailModule.forRootAsync({
      imports: [ConfigModule],
      useFactory: (configService: ConfigService) =>
        mailOptions({
          NODE_ENV: configService.get<string>(ENV.NODE_ENV),
          SMTP_HOST: configService.get<string>(ENV.SMTP_HOST),
          SMTP_PORT: configService.get<string>(ENV.SMTP_PORT),
          SMTP_SECURE: configService.get<string>(ENV.SMTP_SECURE),
          SMTP_USER: configService.get<string>(ENV.SMTP_USER),
          SMTP_PASS: configService.get<string>(ENV.SMTP_PASS),
          MAIL_FROM: configService.get<string>(ENV.MAIL_FROM)
        }),
      inject: [ConfigService]
    }),
    HealthModule,
    MailerModule
  ]
})
export class AppModule {}
