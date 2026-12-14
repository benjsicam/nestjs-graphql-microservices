import { describe, expect, it, vi } from 'vitest'

import { failure, mockGraphQL, ok } from '../testing/graphql'
import { request } from './client'
import { ERROR_CODES, GraphQLRequestError } from './errors'
import { ME } from '../auth/auth.operations'
import { viewer } from '../testing/fixtures'
import { GRAPHQL_PATH } from './graphql.constants'

describe('request', () => {
  it('posts the operation as JSON to the GraphQL path, with the cookies, and resolves with its data', async () => {
    mockGraphQL({ Me: () => ok({ me: viewer }) })

    await expect(request(ME)).resolves.toEqual({ me: viewer })

    const [url, init] = vi.mocked(fetch).mock.calls[0]

    expect(url).toBe(GRAPHQL_PATH)
    expect(init).toMatchObject({ method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' } })
    expect(JSON.parse(init?.body as string)).toEqual({ query: ME.toString() })
  })

  it('rejects with the errors the gateway answered with', async () => {
    mockGraphQL({ Me: () => failure(ERROR_CODES.NOT_FOUND, 'Record not found.') })

    await expect(request(ME)).rejects.toMatchObject({ code: ERROR_CODES.NOT_FOUND, message: 'Record not found.' })
  })

  it('rejects when the answer has no data', async () => {
    mockGraphQL({ Me: () => ({}) })

    await expect(request(ME)).rejects.toBeInstanceOf(GraphQLRequestError)
  })

  it('rejects with no errors when the server is unreachable', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')))

    await expect(request(ME)).rejects.toMatchObject({ errors: [] })
  })

  it('rejects with no errors when the answer is not JSON', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('Bad gateway', { status: 502 })))

    await expect(request(ME)).rejects.toMatchObject({ errors: [], status: 502 })
  })

  it('refreshes an expired session and sends the operation again', async () => {
    let expired = true
    const { callsOf } = mockGraphQL({
      Me: () => (expired ? failure(ERROR_CODES.UNAUTHENTICATED) : ok({ me: viewer })),
      RefreshToken: () => {
        expired = false
        return ok({ refreshToken: { user: { id: 'user-1' } } })
      }
    })

    await expect(request(ME)).resolves.toEqual({ me: viewer })
    expect(callsOf('Me')).toHaveLength(2)
  })

  it('refreshes once for the operations that find the session expired together', async () => {
    let expired = true
    const { callsOf } = mockGraphQL({
      Me: () => (expired ? failure(ERROR_CODES.UNAUTHENTICATED) : ok({ me: viewer })),
      RefreshToken: async () => {
        await new Promise((resolve) => setTimeout(resolve, 10))
        expired = false
        return ok({ refreshToken: { user: { id: 'user-1' } } })
      }
    })

    await Promise.all([request(ME), request(ME), request(ME)])

    expect(callsOf('RefreshToken')).toHaveLength(1)
  })

  it('rejects with the original error when the session cannot be refreshed', async () => {
    const { callsOf } = mockGraphQL({ Me: () => failure(ERROR_CODES.UNAUTHENTICATED) })

    await expect(request(ME)).rejects.toMatchObject({ code: ERROR_CODES.UNAUTHENTICATED })
    expect(callsOf('Me')).toHaveLength(1)
  })
})
