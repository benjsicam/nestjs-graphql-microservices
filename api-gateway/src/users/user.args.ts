import { ArgsType, Field } from '@nestjs/graphql'

import { ConnectionArgs, SearchArgs } from '../commons/commons.args'
import { UserOrderByInput, UserWhereInput } from './user.inputs'

@ArgsType()
export class UsersArgs extends ConnectionArgs {
  @Field(() => UserWhereInput, { nullable: true })
  where?: UserWhereInput

  @Field(() => [UserOrderByInput], { nullable: true })
  orderBy?: UserOrderByInput[]
}

@ArgsType()
export class UserCountArgs extends SearchArgs {
  @Field(() => UserWhereInput, { nullable: true })
  where?: UserWhereInput
}
