import { describe, expect, it } from 'vitest'

import { currentRequestId, requestContext, requestIdFrom } from './request-context'

describe('request-context', () => {
  it.each(['req-1', '0f8c1c1e-5b0a-4c1e-9a43-0c7d4b3f9d21', 'a.b:c_d-e'])('keeps the usable request id %s', (id) => {
    expect(requestIdFrom(id)).toBe(id)
  })

  it.each([undefined, '', 'has space', 'line\nbreak', 'x'.repeat(129), Buffer.from('id'), 42])('replaces %p with a new id', (value) => {
    expect(requestIdFrom(value)).toMatch(/^[0-9a-f-]{36}$/)
  })

  it('gives the id of the request being handled', async () => {
    expect(currentRequestId()).toBeUndefined()

    await requestContext.run({ requestId: 'req-1' }, async () => {
      await Promise.resolve()

      expect(currentRequestId()).toBe('req-1')
    })
  })
})
