import { ArgsType, Field } from '@nestjs/graphql'

import { ConnectionArgs, SearchArgs } from '../commons/commons.args'
import { PostOrderByInput, PostWhereInput } from './post.inputs'

@ArgsType()
export class PostsArgs extends ConnectionArgs {
  @Field(() => PostWhereInput, { nullable: true })
  where?: PostWhereInput

  @Field(() => [PostOrderByInput], { nullable: true })
  orderBy?: PostOrderByInput[]
}

@ArgsType()
export class PostCountArgs extends SearchArgs {
  @Field(() => PostWhereInput, { nullable: true })
  where?: PostWhereInput
}
