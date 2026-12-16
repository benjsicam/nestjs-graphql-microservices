import { Comment } from './comment.model'

/**
 * The comments of a draft are its author's alone to read, as the draft is. Each comment records whether its post is a
 * draft and who wrote it (see comments-svc's setPostVisibility), so that every list, count and lookup can filter on it.
 */

/** The filter of the comments someone may read (in comments-svc's field names): those of published posts, and those of their own drafts. */
export const commentsVisibleTo = (viewer?: { id: string }): Record<string, unknown> => (viewer ? { OR: [{ postDraft: false }, { postAuthor: viewer.id }] } : { postDraft: false })

/** Whether someone may read a comment. proto3 leaves out a false postDraft, so that a missing one is visible. */
export const isCommentVisibleTo = (comment: Pick<Comment, 'postDraft' | 'postAuthor'>, viewer?: { id: string }): boolean =>
  comment.postDraft !== true || (viewer !== undefined && comment.postAuthor === viewer.id)
