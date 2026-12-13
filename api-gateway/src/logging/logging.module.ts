import { Module } from '@nestjs/common'
import { ConfigModule, ConfigService } from '@nestjs/config'
import { LoggerModule } from 'nestjs-pino'

import { httpLoggerOptions } from './logger.options'

/** Structured logs (see loggerOptions), with one line per HTTP request (see httpLoggerOptions). */
@Module({
  imports: [
    LoggerModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => ({
        pinoHttp: httpLoggerOptions({
          NODE_ENV: configService.get<string>('NODE_ENV'),
          LOG_LEVEL: configService.get<string>('LOG_LEVEL'),
          LOG_FORMAT: configService.get<string>('LOG_FORMAT')
        })
      })
    })
  ]
})
export class LoggingModule {}
