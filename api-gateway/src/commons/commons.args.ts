import { ArgsType, Field, Int } from '@nestjs/graphql'

/** The search argument of the count queries; `where` is added per type. */
@ArgsType()
export class SearchArgs {
  @Field({ nullable: true })
  q?: string
}

/** The search and Relay pagination arguments of the connection fields; `where` and `orderBy` are added per type. */
@ArgsType()
export class ConnectionArgs extends SearchArgs {
  @Field(() => Int, { nullable: true })
  first?: number

  @Field(() => Int, { nullable: true })
  last?: number

  @Field({ nullable: true })
  before?: string

  @Field({ nullable: true })
  after?: string
}
