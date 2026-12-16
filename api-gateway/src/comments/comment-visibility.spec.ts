import { describe, expect, it } from 'vitest'

import { commentsVisibleTo, isCommentVisibleTo } from './comment-visibility'

describe('commentsVisibleTo', () => {
  it('leaves out every comment on a draft for a visitor', () => {
    expect(commentsVisibleTo()).toEqual({ postDraft: false })
  })

  it("adds the comments on the viewer's own drafts", () => {
    expect(commentsVisibleTo({ id: 'u1' })).toEqual({ OR: [{ postDraft: false }, { postAuthor: 'u1' }] })
  })
})

describe('isCommentVisibleTo', () => {
  it('shows a comment on a published post to anyone', () => {
    expect(isCommentVisibleTo({ postDraft: false, postAuthor: 'u1' })).toBe(true)
    expect(isCommentVisibleTo({ postAuthor: 'u1' })).toBe(true)
  })

  it("shows a comment on a draft to the draft's author only", () => {
    expect(isCommentVisibleTo({ postDraft: true, postAuthor: 'u1' }, { id: 'u1' })).toBe(true)
    expect(isCommentVisibleTo({ postDraft: true, postAuthor: 'u1' }, { id: 'u2' })).toBe(false)
    expect(isCommentVisibleTo({ postDraft: true, postAuthor: 'u1' })).toBe(false)
  })
})
