import { useCallback, useState } from 'react'

/** The ids of the items that arrived live (by subscription), which their lists mark as they appear. */
export const useFreshIds = (): [ReadonlySet<string>, (id: string) => void] => {
  const [ids, setIds] = useState<ReadonlySet<string>>(() => new Set())
  const add = useCallback((id: string) => setIds((current) => new Set(current).add(id)), [])

  return [ids, add]
}
