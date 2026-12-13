import { describe, expect, it } from 'vitest'

import { TEMPLATES, isSingleAddress, templateContext } from './templates'

describe('templateContext', () => {
  const definition = { subject: 'Test', fields: { name: 'text', link: 'url', minutes: 'minutes', changes: 'list' } } as const

  const valid = { name: 'Ada', link: 'https://blog.example/reset?token=abc', minutes: 30, changes: ['name'] }

  it('returns the declared fields only', () => {
    expect(templateContext(definition, { ...valid, extra: true })).toEqual({ context: valid })
  })

  it.each([
    ['name', undefined],
    ['name', ''],
    ['name', '   '],
    ['name', 42],
    ['link', 'not a url'],
    ['link', 'javascript:alert(1)'],
    ['link', 'data:text/html,hi'],
    ['link', 7],
    ['minutes', 0],
    ['minutes', 1.5],
    ['minutes', '30'],
    ['changes', []],
    ['changes', 'name'],
    ['changes', ['name', '']]
  ])('names %s as invalid when it is %j', (field, value) => {
    expect(templateContext(definition, { ...valid, [field]: value })).toEqual({ invalid: field })
  })

  it('takes http links too', () => {
    expect(templateContext(definition, { ...valid, link: 'http://localhost:8080/reset' })).toEqual({ context: { ...valid, link: 'http://localhost:8080/reset' } })
  })
})

describe('isSingleAddress', () => {
  it.each(['ada@example.com', 'ada.lovelace+blog@mail.example.co.uk'])('accepts %s', (to) => {
    expect(isSingleAddress(to)).toBe(true)
  })

  it.each(['', 'ada', 'ada@localhost', 'a,b@example.com', 'ada@example.com\r\nBcc: eve@example.com', `${'a'.repeat(250)}@example.com`, 42, null])('refuses %j', (to) => {
    expect(isSingleAddress(to)).toBe(false)
  })
})

describe('TEMPLATES', () => {
  it('has a subject and fields for each template', () => {
    for (const definition of Object.values(TEMPLATES)) {
      expect(definition.subject).not.toBe('')
      expect(Object.keys(definition.fields).length).toBeGreaterThan(0)
    }
  })
})
