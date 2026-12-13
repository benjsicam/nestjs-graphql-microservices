import { Module } from '@nestjs/common'

import { UsersController } from './users.controller'
import { UsersService } from './users.service'
import { USERS_SERVICE } from './users.constants'

@Module({
  providers: [{ provide: USERS_SERVICE, useClass: UsersService }],
  controllers: [UsersController]
})
export class UsersModule {}
