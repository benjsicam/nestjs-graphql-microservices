import { Field, ID, InputType } from '@nestjs/graphql'

import { DateTimeFilter, IntFilter, SortOrder, StringFilter, UuidFilter } from '../commons/commons.inputs'

@InputType()
export class CreateCommentInput {
  @Field()
  text: string

  @Field(() => ID)
  post: string
}

@InputType()
export class UpdateCommentInput {
  @Field({ nullable: true })
  text?: string
}

@InputType()
export class CommentWhereInput {
  @Field(() => [CommentWhereInput], { nullable: true })
  AND?: CommentWhereInput[]

  @Field(() => [CommentWhereInput], { nullable: true })
  OR?: CommentWhereInput[]

  @Field(() => [CommentWhereInput], { nullable: true })
  NOT?: CommentWhereInput[]

  @Field(() => UuidFilter, { nullable: true })
  id?: UuidFilter

  @Field(() => StringFilter, { nullable: true })
  text?: StringFilter

  @Field(() => UuidFilter, { nullable: true })
  author?: UuidFilter

  @Field(() => UuidFilter, { nullable: true })
  post?: UuidFilter

  @Field(() => DateTimeFilter, { nullable: true })
  createdAt?: DateTimeFilter

  @Field(() => DateTimeFilter, { nullable: true })
  updatedAt?: DateTimeFilter

  @Field(() => IntFilter, { nullable: true })
  version?: IntFilter
}

@InputType()
export class CommentOrderByInput {
  @Field(() => SortOrder, { nullable: true })
  id?: SortOrder

  @Field(() => SortOrder, { nullable: true })
  text?: SortOrder

  @Field(() => SortOrder, { nullable: true })
  author?: SortOrder

  @Field(() => SortOrder, { nullable: true })
  post?: SortOrder

  @Field(() => SortOrder, { nullable: true })
  createdAt?: SortOrder

  @Field(() => SortOrder, { nullable: true })
  updatedAt?: SortOrder

  @Field(() => SortOrder, { nullable: true })
  version?: SortOrder
}
