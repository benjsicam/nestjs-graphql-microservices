import { describe, expect, it } from 'vitest'

import { checkAge, checkLength, LIMITS } from './input-limits'

describe('checkLength', () => {
  it('lets through a value within the limits, or none', () => {
    expect(() => checkLength('title', 'Hello', LIMITS.TITLE_MAX_LENGTH, 1)).not.toThrow()
    expect(() => checkLength('title', undefined, LIMITS.TITLE_MAX_LENGTH, 1)).not.toThrow()
    expect(() => checkLength('title', null, LIMITS.TITLE_MAX_LENGTH, 1)).not.toThrow()
  })

  it('refuses a value that is too short or too long', () => {
    expect(() => checkLength('title', '', 200, 1)).toThrow('title must be 1 to 200 characters.')
    expect(() => checkLength('title', 'a'.repeat(201), 200, 1)).toThrow('title must be 1 to 200 characters.')
    expect(() => checkLength('body', 'a'.repeat(11), 10)).toThrow('body must be at most 10 characters.')
  })

  it('counts characters, not UTF-16 units', () => {
    expect(() => checkLength('text', '😀'.repeat(10), 10)).not.toThrow()
  })
})

describe('checkAge', () => {
  it('refuses an age over the limit', () => {
    expect(() => checkAge(LIMITS.AGE_MAX)).not.toThrow()
    expect(() => checkAge(null)).not.toThrow()
    expect(() => checkAge(LIMITS.AGE_MAX + 1)).toThrow('age must be at most 150.')
  })
})
