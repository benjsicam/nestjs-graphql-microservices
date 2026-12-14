import { Field, ID, Int, ObjectType } from '@nestjs/graphql'

import { DeletePayload, ErrorPayload, PageInfo } from '../commons/commons.model'
import { DateTime, UnsignedInt } from '../graphql/scalars'

/**
 * A user as the users service returns it. UsersTypeResolver adds the `posts` and `comments` connections.
 * The password hash is never exposed in the schema.
 */
@ObjectType()
export class User {
  @Field(() => ID)
  id: string

  @Field()
  name: string

  // Resolved by UsersTypeResolver: only the user themselves sees it
  email: string

  // Only when asked for (login, current-password checks): findUnique, which reads through the users service's cache,
  // leaves it out
  password?: string

  @Field(() => UnsignedInt, { nullable: true })
  age?: number

  @Field(() => DateTime)
  createdAt: string

  @Field(() => DateTime)
  updatedAt: string

  @Field(() => Int)
  version: number
}

@ObjectType()
export class UserEdge {
  @Field(() => User)
  node: User

  @Field()
  cursor: string
}

@ObjectType()
export class UsersConnection {
  @Field(() => [UserEdge])
  edges: UserEdge[]

  @Field(() => PageInfo)
  pageInfo: PageInfo
}

@ObjectType()
export class UserPayload {
  @Field(() => [ErrorPayload], { nullable: 'itemsAndList' })
  errors?: ErrorPayload[]

  @Field(() => User, { nullable: true })
  user?: User
}

@ObjectType()
export class DeleteAccountPayload extends DeletePayload {}
