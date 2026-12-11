import { Module } from '@nestjs/common'
import { LoggerModule } from 'nestjs-pino'

import { UsersController } from './users.controller'
import { UsersService } from './users.service'

@Module({
  imports: [LoggerModule],
  providers: [{ provide: 'UsersService', useClass: UsersService }],
  controllers: [UsersController]
})
export class UsersModule {}
