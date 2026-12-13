import { ArgsType, Field } from '@nestjs/graphql'

import { ConnectionArgs, SearchArgs } from '../commons/commons.args'
import { CommentOrderByInput, CommentWhereInput } from './comment.inputs'

@ArgsType()
export class CommentsArgs extends ConnectionArgs {
  @Field(() => CommentWhereInput, { nullable: true })
  where?: CommentWhereInput

  @Field(() => [CommentOrderByInput], { nullable: true })
  orderBy?: CommentOrderByInput[]
}

@ArgsType()
export class CommentCountArgs extends SearchArgs {
  @Field(() => CommentWhereInput, { nullable: true })
  where?: CommentWhereInput
}
