import { describe, expect, it } from 'vitest'

import { serialize } from './serialize'

describe('serialize', () => {
  it('converts dates to ISO strings', () => {
    expect(serialize({ id: 'a', createdAt: new Date('2026-01-02T03:04:05.000Z'), age: 1 })).toEqual({ id: 'a', createdAt: '2026-01-02T03:04:05.000Z', age: 1 })
  })

  it('passes null through', () => {
    expect(serialize(null)).toBeNull()
  })
})
