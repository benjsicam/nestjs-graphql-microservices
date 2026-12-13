import { Field, InputType } from '@nestjs/graphql'

import { DateTimeFilter, IntFilter, SortOrder, StringFilter, UuidFilter } from '../commons/commons.inputs'
import { EmailAddress, UnsignedInt } from '../graphql/scalars'

@InputType()
export class SignupUserInput {
  @Field()
  name: string

  @Field(() => EmailAddress)
  email: string

  @Field()
  password: string

  @Field(() => UnsignedInt, { nullable: true })
  age?: number
}

@InputType()
export class LoginUserInput {
  @Field(() => EmailAddress)
  email: string

  @Field()
  password: string
}

@InputType()
export class UpdateProfileInput {
  @Field({ nullable: true })
  name?: string

  @Field(() => UnsignedInt, { nullable: true })
  age?: number
}

@InputType()
export class UpdateEmailInput {
  @Field(() => EmailAddress)
  email: string

  @Field()
  currentPassword: string
}

@InputType()
export class UpdatePasswordInput {
  @Field()
  currentPassword: string

  @Field()
  newPassword: string

  @Field()
  confirmPassword: string
}

@InputType()
export class ForgotPasswordInput {
  @Field(() => EmailAddress)
  email: string
}

@InputType()
export class ResetPasswordInput {
  @Field({ description: 'The token of the password reset link' })
  token: string

  @Field()
  newPassword: string

  @Field()
  confirmPassword: string
}

@InputType()
export class UserWhereInput {
  @Field(() => [UserWhereInput], { nullable: true })
  AND?: UserWhereInput[]

  @Field(() => [UserWhereInput], { nullable: true })
  OR?: UserWhereInput[]

  @Field(() => [UserWhereInput], { nullable: true })
  NOT?: UserWhereInput[]

  @Field(() => UuidFilter, { nullable: true })
  id?: UuidFilter

  @Field(() => StringFilter, { nullable: true })
  name?: StringFilter

  @Field(() => StringFilter, { nullable: true })
  email?: StringFilter

  @Field(() => IntFilter, { nullable: true })
  age?: IntFilter

  @Field(() => DateTimeFilter, { nullable: true })
  createdAt?: DateTimeFilter

  @Field(() => DateTimeFilter, { nullable: true })
  updatedAt?: DateTimeFilter

  @Field(() => IntFilter, { nullable: true })
  version?: IntFilter
}

@InputType()
export class UserOrderByInput {
  @Field(() => SortOrder, { nullable: true })
  id?: SortOrder

  @Field(() => SortOrder, { nullable: true })
  name?: SortOrder

  @Field(() => SortOrder, { nullable: true })
  email?: SortOrder

  @Field(() => SortOrder, { nullable: true })
  age?: SortOrder

  @Field(() => SortOrder, { nullable: true })
  createdAt?: SortOrder

  @Field(() => SortOrder, { nullable: true })
  updatedAt?: SortOrder

  @Field(() => SortOrder, { nullable: true })
  version?: SortOrder
}
