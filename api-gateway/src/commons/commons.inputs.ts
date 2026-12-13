import { Field, ID, InputType, Int, registerEnumType } from '@nestjs/graphql'

import { DateTime } from '../graphql/scalars'

// Filter and sort inputs. They mirror Prisma Client's where and orderBy inputs,
// and are passed through to the microservices as they are.

export enum SortOrder {
  asc = 'asc',
  desc = 'desc'
}

export enum QueryMode {
  default = 'default',
  insensitive = 'insensitive'
}

registerEnumType(SortOrder, { name: 'SortOrder' })
registerEnumType(QueryMode, { name: 'QueryMode' })

@InputType()
export class NestedStringFilter {
  @Field({ nullable: true })
  equals?: string;

  @Field(() => [String], { nullable: true })
  in?: string[]

  @Field(() => [String], { nullable: true })
  notIn?: string[]

  @Field({ nullable: true })
  lt?: string

  @Field({ nullable: true })
  lte?: string

  @Field({ nullable: true })
  gt?: string

  @Field({ nullable: true })
  gte?: string

  @Field({ nullable: true })
  contains?: string

  @Field({ nullable: true })
  startsWith?: string

  @Field({ nullable: true })
  endsWith?: string

  @Field(() => NestedStringFilter, { nullable: true })
  not?: NestedStringFilter
}

@InputType()
export class StringFilter {
  @Field({ nullable: true })
  equals?: string;

  @Field(() => [String], { nullable: true })
  in?: string[]

  @Field(() => [String], { nullable: true })
  notIn?: string[]

  @Field({ nullable: true })
  lt?: string

  @Field({ nullable: true })
  lte?: string

  @Field({ nullable: true })
  gt?: string

  @Field({ nullable: true })
  gte?: string

  @Field({ nullable: true })
  contains?: string

  @Field({ nullable: true })
  startsWith?: string

  @Field({ nullable: true })
  endsWith?: string

  @Field(() => QueryMode, { nullable: true })
  mode?: QueryMode

  @Field(() => NestedStringFilter, { nullable: true })
  not?: NestedStringFilter
}

@InputType()
export class UuidFilter {
  @Field(() => ID, { nullable: true })
  equals?: string;

  @Field(() => [ID], { nullable: true })
  in?: string[]

  @Field(() => [ID], { nullable: true })
  notIn?: string[]

  @Field(() => UuidFilter, { nullable: true })
  not?: UuidFilter
}

@InputType()
export class IntFilter {
  @Field(() => Int, { nullable: true })
  equals?: number;

  @Field(() => [Int], { nullable: true })
  in?: number[]

  @Field(() => [Int], { nullable: true })
  notIn?: number[]

  @Field(() => Int, { nullable: true })
  lt?: number

  @Field(() => Int, { nullable: true })
  lte?: number

  @Field(() => Int, { nullable: true })
  gt?: number

  @Field(() => Int, { nullable: true })
  gte?: number

  @Field(() => IntFilter, { nullable: true })
  not?: IntFilter
}

@InputType()
export class BoolFilter {
  @Field({ nullable: true })
  equals?: boolean

  @Field(() => BoolFilter, { nullable: true })
  not?: BoolFilter
}

@InputType()
export class DateTimeFilter {
  @Field(() => DateTime, { nullable: true })
  equals?: string;

  @Field(() => [DateTime], { nullable: true })
  in?: string[]

  @Field(() => [DateTime], { nullable: true })
  notIn?: string[]

  @Field(() => DateTime, { nullable: true })
  lt?: string

  @Field(() => DateTime, { nullable: true })
  lte?: string

  @Field(() => DateTime, { nullable: true })
  gt?: string

  @Field(() => DateTime, { nullable: true })
  gte?: string

  @Field(() => DateTimeFilter, { nullable: true })
  not?: DateTimeFilter
}
