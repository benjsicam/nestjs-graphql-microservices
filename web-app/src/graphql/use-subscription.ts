import { useEffect, useEffectEvent } from 'react'

import type { TypedDocumentString } from './generated/graphql'
import { subscribe } from './subscriptions'

/** Subscribes while the component is mounted (and `enabled`), and again whenever the variables change. */
export const useSubscription = <TResult, TVariables>(document: TypedDocumentString<TResult, TVariables>, variables: TVariables, onData: (data: TResult) => void, enabled = true): void => {
  const handleData = useEffectEvent(onData)
  const key = JSON.stringify(variables)

  useEffect(() => {
    if (!enabled) return undefined

    return subscribe(document, JSON.parse(key) as TVariables, handleData)
  }, [document, key, enabled])
}
