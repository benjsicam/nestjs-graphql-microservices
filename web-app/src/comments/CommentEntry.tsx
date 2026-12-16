import { useState, type FormEvent } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Link } from 'react-router'

import { userPath } from '../app/routes.constants'
import { request } from '../graphql/client'
import { Button } from '../ui/Button'
import { BUTTON_VARIANTS } from '../ui/button.constants'
import { DateTime } from '../ui/DateTime'
import { ErrorMessage } from '../ui/Feedback'
import { TextAreaField } from '../ui/Field'
import { useForm } from '../ui/use-form'
import { DELETE_COMMENT, UPDATE_COMMENT } from './comments.operations'
import { COMMENTS_QUERY_KEYS, postCommentsQuery, type CommentItem } from './comments.queries'
import { COMMENT_MAX_LENGTH } from '../app/limits.constants'

const MODES = { VIEW: 'view', EDIT: 'edit', CONFIRM_DELETE: 'confirm-delete' } as const

type Mode = (typeof MODES)[keyof typeof MODES]

interface CommentEntryProps {
  post: string
  comment: CommentItem
  /** Whether the viewer wrote it, and so may edit and delete it */
  isAuthor: boolean
  /** Whether it arrived live, and is marked as it appears */
  isFresh: boolean
}

export const CommentEntry = ({ post, comment, isAuthor, isFresh }: CommentEntryProps) => {
  const [mode, setMode] = useState<Mode>(MODES.VIEW)
  const queryClient = useQueryClient()
  const { values, field } = useForm({ text: comment.text })
  const listKey = postCommentsQuery(post).queryKey

  const updateComment = useMutation({
    mutationFn: () => request(UPDATE_COMMENT, { id: comment.id, data: { text: values.text } }),
    onSuccess: ({ updateComment }) => {
      const updated = updateComment.comment

      if (updated) {
        queryClient.setQueryData(listKey, (data) => data && { ...data, pages: data.pages.map((page) => ({ ...page, nodes: page.nodes.map((node) => (node.id === updated.id ? updated : node)) })) })
      }

      setMode(MODES.VIEW)
    }
  })

  const deleteComment = useMutation({
    mutationFn: () => request(DELETE_COMMENT, { id: comment.id }),
    onSuccess: () => {
      queryClient.setQueryData(listKey, (data) => data && { ...data, pages: data.pages.map((page) => ({ ...page, nodes: page.nodes.filter(({ id }) => id !== comment.id) })) })
      void queryClient.invalidateQueries({ queryKey: COMMENTS_QUERY_KEYS.count(post) })
    }
  })

  const save = (event: FormEvent) => {
    event.preventDefault()
    updateComment.mutate()
  }

  return (
    <li className={['comment', isFresh && 'is-fresh'].filter(Boolean).join(' ')}>
      <p className="byline">
        <Link to={userPath(comment.author.id)}>{comment.author.name}</Link>, <DateTime value={comment.createdAt} withTime />
        {comment.updatedAt !== comment.createdAt && ' (edited)'}
      </p>
      {mode === MODES.EDIT ? (
        <form className="form form--wide" onSubmit={save}>
          <TextAreaField label="Edit your comment" maxLength={COMMENT_MAX_LENGTH} required rows={3} {...field('text')} />
          <ErrorMessage error={updateComment.error} />
          <div className="form__actions">
            <Button type="submit" busy={updateComment.isPending} busyLabel="Saving…">
              Save comment
            </Button>
            <Button variant={BUTTON_VARIANTS.QUIET} disabled={updateComment.isPending} onClick={() => setMode(MODES.VIEW)}>
              Cancel
            </Button>
          </div>
        </form>
      ) : (
        <p className="comment__text">{comment.text}</p>
      )}
      {isAuthor && mode === MODES.VIEW && (
        <div className="comment__actions">
          <Button variant={BUTTON_VARIANTS.QUIET} onClick={() => setMode(MODES.EDIT)}>
            Edit
          </Button>
          <Button variant={BUTTON_VARIANTS.QUIET} onClick={() => setMode(MODES.CONFIRM_DELETE)}>
            Delete
          </Button>
        </div>
      )}
      {mode === MODES.CONFIRM_DELETE && (
        <div className="confirm">
          <span>Delete this comment?</span>
          <Button variant={BUTTON_VARIANTS.DANGER} busy={deleteComment.isPending} busyLabel="Deleting…" onClick={() => deleteComment.mutate()}>
            Delete comment
          </Button>
          <Button variant={BUTTON_VARIANTS.QUIET} disabled={deleteComment.isPending} onClick={() => setMode(MODES.VIEW)}>
            Keep it
          </Button>
          <ErrorMessage error={deleteComment.error} />
        </div>
      )}
    </li>
  )
}
