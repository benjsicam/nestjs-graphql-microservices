import { describe, expect, it } from 'vitest'

import { isVisibleTo, type Post } from './post.model'

const post = (overrides: Partial<Post>): Post => ({ id: 'p1', title: 'Title', body: 'Body', published: false, author: 'u1', ...overrides }) as Post

describe('isVisibleTo', () => {
  it('shows a published post to anyone', () => {
    expect(isVisibleTo(post({ published: true }))).toBe(true)
    expect(isVisibleTo(post({ published: true }), { id: 'u2' })).toBe(true)
  })

  it('shows a draft only to its author', () => {
    expect(isVisibleTo(post({}), { id: 'u1' })).toBe(true)
    expect(isVisibleTo(post({}), { id: 'u2' })).toBe(false)
    expect(isVisibleTo(post({}))).toBe(false)
  })

  it('shows a draft without an author to no one, signed in or not', () => {
    expect(isVisibleTo(post({ author: undefined }))).toBe(false)
    expect(isVisibleTo(post({ author: undefined }), { id: 'u1' })).toBe(false)
  })
})
