import { describe, expect, it } from 'vitest'

import { trustProxy } from './app.setup'

describe('trustProxy', () => {
  it.each([undefined, '', 'false'])('trusts no proxy for %p', (value) => {
    expect(trustProxy(value)).toBe(false)
  })

  it('trusts every proxy for "true"', () => {
    expect(trustProxy('true')).toBe(true)
  })

  it('trusts that many hops for a number', () => {
    const trust = trustProxy('1') as (address: string, hop: number) => boolean

    expect(trust('10.0.0.1', 0)).toBe(true)
    expect(trust('203.0.113.7', 1)).toBe(false)
  })

  it('passes a list of addresses or CIDRs on to Fastify', () => {
    expect(trustProxy('10.0.0.0/8, 127.0.0.1')).toBe('10.0.0.0/8, 127.0.0.1')
  })
})
