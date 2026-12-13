import type { TypedDocumentString } from '../graphql/generated/graphql'

interface ActiveSubscription {
  operationName: string
  variables: unknown
  onData: (data: unknown) => void
}

const active = new Set<ActiveSubscription>()

const operationName = (document: { toString(): string }): string => /subscription\s+(\w+)/.exec(document.toString())?.[1] ?? ''

/** Stands in for graphql/subscriptions.ts: keeps the subscriptions open in memory. */
export const subscribe = <TResult, TVariables>(document: TypedDocumentString<TResult, TVariables>, variables: TVariables, onData: (data: TResult) => void): (() => void) => {
  const subscription: ActiveSubscription = { operationName: operationName(document), variables, onData: onData as (data: unknown) => void }

  active.add(subscription)

  return () => active.delete(subscription)
}

/** Sends an event to the open subscriptions of an operation, as the gateway would. */
export const publish = (name: string, data: unknown, matches: (variables: unknown) => boolean = () => true): void => {
  for (const subscription of active) if (subscription.operationName === name && matches(subscription.variables)) subscription.onData(data)
}

/** The open subscriptions of an operation. */
export const openSubscriptions = (name: string): unknown[] => [...active].filter((subscription) => subscription.operationName === name).map(({ variables }) => variables)
