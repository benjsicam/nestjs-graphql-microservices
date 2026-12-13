import { describe, expect, it } from 'vitest'

import { corsOptions, isAllowedOrigin, parseOrigins } from './security'

describe('security', () => {
  it('reads the allowed origins, ignoring blanks and trailing slashes', () => {
    expect(parseOrigins(' https://a.example/, ,https://b.example:8443 ')).toEqual(['https://a.example', 'https://b.example:8443'])
    expect(parseOrigins()).toEqual([])
  })

  it.each([
    [undefined, true],
    ['https://a.example', true],
    ['http://gateway:3000', true],
    ['https://gateway:3000', true],
    ['http://gateway:3001', false],
    ['https://evil.example', false],
    ['null', false]
  ])('allows a page on %s: %s', (origin, allowed) => {
    expect(isAllowedOrigin(origin, 'gateway:3000', ['https://a.example'])).toBe(allowed)
  })

  it('gives CORS headers to allowed origins only', () => {
    const options = corsOptions(['https://a.example'])
    const request = (origin?: string) => new Request('http://gateway/', { headers: origin ? { origin } : {} })

    expect(options(request())).toBe(false)
    expect(options(request('https://evil.example'))).toBe(false)
    expect(options(request('https://a.example'))).toEqual(expect.objectContaining({ origin: ['https://a.example'], credentials: true }))
  })
})
