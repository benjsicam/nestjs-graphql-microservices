import { describe, expect, it } from 'vitest'

import { addressRedactedError, redactAddresses } from './redact'

describe('redactAddresses', () => {
  it('replaces the recipient and any other address', () => {
    expect(redactAddresses('550 5.1.1 <jane.doe+blog@example.com>: Recipient address rejected; also bob@mail.example.org', 'jane.doe+blog@example.com')).toBe('550 5.1.1 <[address]>: Recipient address rejected; also [address]')
  })

  it.each([
    ["550 <o'brien@example.com>: no such user", "o'brien@example.com"],
    ['550 <"jane doe"@example.com>: no such user', '"jane doe"@example.com'],
    ['550 user unknown: x!y%z@example.com', '']
  ])('replaces the unusual address in %s', (message, to) => {
    const redacted = redactAddresses(message, to)

    expect(redacted).not.toContain('@')
    expect(redacted).not.toContain('brien')
    expect(redacted).not.toContain('jane')
  })
})

describe('addressRedactedError', () => {
  it('keeps the name, and turns what is not an error into one', () => {
    expect(addressRedactedError(Object.assign(new TypeError('bad bob@example.com'), { retry: false }), '')).toMatchObject({ name: 'TypeError', message: 'bad [address]', retry: false })
    expect(addressRedactedError('refused for bob@example.com', '').message).toBe('refused for [address]')
    expect(addressRedactedError(Object.assign(new Error('no stack'), { stack: undefined }), '').stack).toBeUndefined()
  })
})
