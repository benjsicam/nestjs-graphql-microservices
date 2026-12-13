import { Module } from '@nestjs/common'

import { UsersController } from './users.controller'
import { UsersService } from './users.service'

@Module({
  providers: [{ provide: 'UsersService', useClass: UsersService }],
  controllers: [UsersController]
})
export class UsersModule {}
