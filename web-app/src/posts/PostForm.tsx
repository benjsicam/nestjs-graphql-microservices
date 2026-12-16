import { useRef, type FormEvent } from 'react'

import { Button } from '../ui/Button'
import { BUTTON_VARIANTS } from '../ui/button.constants'
import { ErrorMessage } from '../ui/Feedback'
import { Field, TextAreaField } from '../ui/Field'
import { useForm } from '../ui/use-form'
import { BODY_MAX_LENGTH, TITLE_MAX_LENGTH } from '../app/limits.constants'

export interface PostDraft {
  title: string
  body: string
  published: boolean
}

interface PostFormProps {
  initial?: PostDraft
  submitLabel: string
  busy: boolean
  error: unknown
  onSubmit: (post: PostDraft) => void
}

/** Writes a new post or edits one: it is published, or kept as a draft only its author sees in their posts. */
export const PostForm = ({ initial = { title: '', body: '', published: false }, submitLabel, busy, error, onSubmit }: PostFormProps) => {
  const { values, field } = useForm({ title: initial.title, body: initial.body })

  // Which of the two submit buttons was pressed, so that the browser still checks the fields before either
  const publish = useRef(true)

  const submit = (event: FormEvent) => {
    event.preventDefault()
    onSubmit({ ...values, published: publish.current })
  }

  return (
    <form className="form form--wide" onSubmit={submit}>
      <Field label="Title" maxLength={TITLE_MAX_LENGTH} required {...field('title')} />
      <TextAreaField label="Text" maxLength={BODY_MAX_LENGTH} required rows={14} {...field('body')} />
      <ErrorMessage error={error} />
      <div className="form__actions">
        <Button type="submit" busy={busy} busyLabel="Saving…" onClick={() => (publish.current = true)}>
          {submitLabel}
        </Button>
        <Button type="submit" variant={BUTTON_VARIANTS.QUIET} disabled={busy} onClick={() => (publish.current = false)}>
          {initial.published ? 'Unpublish and save as draft' : 'Save as draft'}
        </Button>
      </div>
    </form>
  )
}
