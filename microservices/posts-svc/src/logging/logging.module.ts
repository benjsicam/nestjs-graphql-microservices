import { Module } from '@nestjs/common'
import { APP_FILTER, APP_INTERCEPTOR } from '@nestjs/core'
import { ConfigModule, ConfigService } from '@nestjs/config'
import { LoggerModule } from 'nestjs-pino'

import { RpcExceptionFilter } from '../commons/rpc-exception.filter'
import { loggerOptions } from './logger.options'
import { RpcLoggingInterceptor } from './rpc-logging.interceptor'
import { ENV } from '../commons/env.constants'

/** Structured logs (see loggerOptions), one line per call (RpcLoggingInterceptor), and gRPC statuses for every error. */
@Module({
  imports: [
    LoggerModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => ({
        pinoHttp: loggerOptions({
          NODE_ENV: configService.get<string>(ENV.NODE_ENV),
          LOG_LEVEL: configService.get<string>(ENV.LOG_LEVEL),
          LOG_FORMAT: configService.get<string>(ENV.LOG_FORMAT)
        })
      })
    })
  ],
  providers: [
    { provide: APP_INTERCEPTOR, useClass: RpcLoggingInterceptor },
    { provide: APP_FILTER, useClass: RpcExceptionFilter }
  ]
})
export class LoggingModule {}
