import { Field, InputType } from '@nestjs/graphql'

import { BoolFilter, DateTimeFilter, IntFilter, SortOrder, StringFilter, UuidFilter } from '../commons/commons.inputs'

@InputType()
export class CreatePostInput {
  @Field()
  title: string

  @Field()
  body: string

  @Field()
  published: boolean
}

@InputType()
export class UpdatePostInput {
  @Field({ nullable: true })
  title?: string

  @Field({ nullable: true })
  body?: string

  @Field({ nullable: true })
  published?: boolean
}

@InputType()
export class PostWhereInput {
  @Field(() => [PostWhereInput], { nullable: true })
  AND?: PostWhereInput[]

  @Field(() => [PostWhereInput], { nullable: true })
  OR?: PostWhereInput[]

  @Field(() => [PostWhereInput], { nullable: true })
  NOT?: PostWhereInput[]

  @Field(() => UuidFilter, { nullable: true })
  id?: UuidFilter

  @Field(() => StringFilter, { nullable: true })
  title?: StringFilter

  @Field(() => StringFilter, { nullable: true })
  body?: StringFilter

  @Field(() => BoolFilter, { nullable: true })
  published?: BoolFilter

  @Field(() => UuidFilter, { nullable: true })
  author?: UuidFilter

  @Field(() => DateTimeFilter, { nullable: true })
  createdAt?: DateTimeFilter

  @Field(() => DateTimeFilter, { nullable: true })
  updatedAt?: DateTimeFilter

  @Field(() => IntFilter, { nullable: true })
  version?: IntFilter
}

@InputType()
export class PostOrderByInput {
  @Field(() => SortOrder, { nullable: true })
  id?: SortOrder

  @Field(() => SortOrder, { nullable: true })
  title?: SortOrder

  @Field(() => SortOrder, { nullable: true })
  body?: SortOrder

  @Field(() => SortOrder, { nullable: true })
  published?: SortOrder

  @Field(() => SortOrder, { nullable: true })
  author?: SortOrder

  @Field(() => SortOrder, { nullable: true })
  createdAt?: SortOrder

  @Field(() => SortOrder, { nullable: true })
  updatedAt?: SortOrder

  @Field(() => SortOrder, { nullable: true })
  version?: SortOrder
}
