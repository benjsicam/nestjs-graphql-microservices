import { parseWhere } from './query-parser'

describe('parseWhere', () => {
  it('returns undefined for an empty string', () => {
    expect(parseWhere('')).toBeUndefined()
    expect(parseWhere(undefined)).toBeUndefined()
  })

  it('parses JSON', () => {
    expect(parseWhere('{"a":1}')).toEqual({ a: 1 })
  })

  it('rejects invalid JSON', () => {
    expect(() => parseWhere('{')).toThrow('The where clause is not valid JSON.')
  })
})
