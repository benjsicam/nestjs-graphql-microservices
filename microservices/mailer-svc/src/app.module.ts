import { Module } from '@nestjs/common'
import { ConfigModule, ConfigService } from '@nestjs/config'
import { MailerModule as MailModule } from '@nestjs-modules/mailer'

import { HealthModule } from './health/health.module'
import { LoggingModule } from './logging/logging.module'
import { MailerModule } from './mailer/mailer.module'
import { mailOptions } from './mail.options'

@Module({
  imports: [
    ConfigModule.forRoot(),
    LoggingModule,
    MailModule.forRootAsync({
      imports: [ConfigModule],
      useFactory: (configService: ConfigService) =>
        mailOptions({
          NODE_ENV: configService.get<string>('NODE_ENV'),
          SMTP_HOST: configService.get<string>('SMTP_HOST'),
          SMTP_PORT: configService.get<string>('SMTP_PORT'),
          SMTP_SECURE: configService.get<string>('SMTP_SECURE'),
          SMTP_USER: configService.get<string>('SMTP_USER'),
          SMTP_PASS: configService.get<string>('SMTP_PASS'),
          MAIL_FROM: configService.get<string>('MAIL_FROM')
        }),
      inject: [ConfigService]
    }),
    HealthModule,
    MailerModule
  ]
})
export class AppModule {}
