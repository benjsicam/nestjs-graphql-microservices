import { describe, expect, it, vi } from 'vitest'

import { ERROR_CODES, GraphQLRequestError } from './errors'
import { createQueryClient } from './query-client'

const unauthenticated = new GraphQLRequestError([{ message: 'Unauthorized', extensions: { code: ERROR_CODES.UNAUTHENTICATED } }])

describe('createQueryClient', () => {
  it('reports a query or mutation refused for want of a session', async () => {
    const onUnauthenticated = vi.fn()
    const client = createQueryClient(onUnauthenticated)

    await client.fetchQuery({ queryKey: ['private'], queryFn: () => Promise.reject(unauthenticated) }).catch(() => undefined)
    await client
      .getMutationCache()
      .build(client, { mutationFn: () => Promise.reject(unauthenticated) })
      .execute(undefined)
      .catch(() => undefined)
    await client.fetchQuery({ queryKey: ['other'], queryFn: () => Promise.reject(new GraphQLRequestError([{ message: 'Nope', extensions: { code: ERROR_CODES.NOT_FOUND } }])) }).catch(() => undefined)

    expect(onUnauthenticated).toHaveBeenCalledTimes(2)
    expect(onUnauthenticated).toHaveBeenCalledWith(client)
  })

  it('retries network failures only', () => {
    const retry = createQueryClient().getDefaultOptions().queries?.retry as (count: number, error: unknown) => boolean

    expect(retry(0, new GraphQLRequestError([]))).toBe(true)
    expect(retry(2, new GraphQLRequestError([]))).toBe(false)
    expect(retry(0, unauthenticated)).toBe(false)
  })

  it('does nothing by default when the session has ended', async () => {
    const client = createQueryClient()

    await expect(client.fetchQuery({ queryKey: ['private'], queryFn: () => Promise.reject(unauthenticated) })).rejects.toBe(unauthenticated)
  })
})
