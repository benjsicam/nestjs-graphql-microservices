import { DateTimeResolver, EmailAddressResolver, UnsignedIntResolver } from 'graphql-scalars'

/**
 * The custom scalars of the schema. Fields name them explicitly, e.g. `@Field(() => DateTime)`, so that no field
 * falls back to the DateTime scalar @nestjs/graphql would otherwise generate for a `Date` property.
 */
export const DateTime = DateTimeResolver
export const EmailAddress = EmailAddressResolver
export const UnsignedInt = UnsignedIntResolver
