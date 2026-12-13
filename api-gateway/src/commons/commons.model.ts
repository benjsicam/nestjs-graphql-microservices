import { Field, Int, ObjectType } from '@nestjs/graphql'

@ObjectType()
export class ErrorPayload {
  @Field({ nullable: true })
  field?: string

  @Field(() => [String], { nullable: 'itemsAndList' })
  message?: string[]
}

@ObjectType()
export class PageInfo {
  @Field()
  startCursor: string

  @Field()
  endCursor: string

  @Field()
  hasNextPage: boolean

  @Field()
  hasPreviousPage: boolean
}

/** The fields every `Delete*Payload` type has. */
@ObjectType({ isAbstract: true })
export abstract class DeletePayload {
  @Field(() => [ErrorPayload], { nullable: 'itemsAndList' })
  errors?: ErrorPayload[]

  @Field(() => Int, { nullable: true })
  count?: number
}
