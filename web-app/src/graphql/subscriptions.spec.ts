import { describe, expect, it, vi } from 'vitest'

import { POST_ADDED } from '../posts/posts.operations'

const client = { subscribe: vi.fn() }

vi.mock('graphql-ws', () => ({ createClient: vi.fn(() => client) }))

const { createClient } = await import('graphql-ws')
// setup.ts replaces the module with a fake for the other tests
const { subscribe, websocketUrl } = await vi.importActual<typeof import('./subscriptions')>('./subscriptions')

describe('subscriptions', () => {
  it('connects to the GraphQL path on the page origin, securely when the page is', () => {
    expect(websocketUrl({ protocol: 'https:', host: 'blog.example.com' })).toBe('wss://blog.example.com/graphql')
    expect(websocketUrl({ protocol: 'http:', host: 'localhost:8080' })).toBe('ws://localhost:8080/graphql')
  })

  it('subscribes over one lazy connection and passes on the data of each event', () => {
    const unsubscribe = vi.fn()
    const onData = vi.fn()

    client.subscribe.mockReturnValue(unsubscribe)

    expect(subscribe(POST_ADDED, {}, onData)).toBe(unsubscribe)
    subscribe(POST_ADDED, {}, onData)

    expect(createClient).toHaveBeenCalledTimes(1)
    expect(vi.mocked(createClient).mock.calls[0][0]).toMatchObject({ url: 'ws://localhost:3000/graphql', lazy: true })
    expect(vi.mocked(createClient).mock.calls[0][0].shouldRetry?.(new Event('close'))).toBe(true)

    const [payload, sink] = client.subscribe.mock.calls[0]

    expect(payload).toEqual({ query: POST_ADDED.toString(), variables: {} })

    sink.next({ data: { postAdded: { id: 'post-1' } } })
    sink.next({ errors: [] })
    sink.error(new Error('closed'))
    sink.complete()

    expect(onData).toHaveBeenCalledTimes(1)
    expect(onData).toHaveBeenCalledWith({ postAdded: { id: 'post-1' } })
  })
})
