import { useId, type FormEvent } from 'react'
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useLocation } from 'react-router'

import { ROUTES } from '../app/routes.constants'
import type { FromLocationState } from '../auth/RequireAuth'
import { useSession } from '../auth/session'
import { request } from '../graphql/client'
import { allNodes, appendNode } from '../graphql/connections'
import { useSubscription } from '../graphql/use-subscription'
import { Button } from '../ui/Button'
import { ErrorMessage, Loading } from '../ui/Feedback'
import { TextAreaField } from '../ui/Field'
import { LoadMore } from '../ui/LoadMore'
import { useForm } from '../ui/use-form'
import { useFreshIds } from '../ui/use-fresh-ids'
import { CommentEntry } from './CommentEntry'
import { COMMENT_ADDED, CREATE_COMMENT } from './comments.operations'
import { COMMENTS_QUERY_KEYS, commentCountQuery, postCommentsQuery, type CommentItem } from './comments.queries'
import { COMMENT_MAX_LENGTH } from '../app/limits.constants'

/** Adds a comment to the post's list (unless it has it already) and counts the comments again. */
const useAddComment = (post: string) => {
  const queryClient = useQueryClient()

  return (comment: CommentItem) => {
    queryClient.setQueryData(postCommentsQuery(post).queryKey, (data) => appendNode(data, comment))
    void queryClient.invalidateQueries({ queryKey: COMMENTS_QUERY_KEYS.count(post) })
  }
}

const CommentForm = ({ post }: { post: string }) => {
  const { values, field, reset } = useForm({ text: '' })
  const addComment = useAddComment(post)
  const createComment = useMutation({
    mutationFn: () => request(CREATE_COMMENT, { data: { post, text: values.text } }),
    onSuccess: ({ createComment }) => {
      if (createComment.comment) addComment(createComment.comment)
      reset()
    }
  })

  const submit = (event: FormEvent) => {
    event.preventDefault()
    createComment.mutate()
  }

  return (
    <form className="form form--wide comment-form" onSubmit={submit}>
      <TextAreaField label="Add a comment" maxLength={COMMENT_MAX_LENGTH} required rows={3} {...field('text')} />
      <ErrorMessage error={createComment.error} />
      <Button type="submit" busy={createComment.isPending} busyLabel="Posting…">
        Post comment
      </Button>
    </form>
  )
}

const countLabel = (count: number | undefined): string => (count === undefined ? 'Comments' : count === 1 ? '1 comment' : `${count} comments`)

/** A post's comments, oldest first; new ones appear as they are posted. */
export const CommentsSection = ({ postId }: { postId: string }) => {
  const headingId = useId()
  const { viewer } = useSession()
  const location = useLocation()
  const comments = useInfiniteQuery(postCommentsQuery(postId))
  const count = useQuery(commentCountQuery(postId))
  const addComment = useAddComment(postId)
  const [freshIds, markFresh] = useFreshIds()

  useSubscription(COMMENT_ADDED, { post: postId }, ({ commentAdded }) => {
    // The viewer's own comment is already on the list (see CommentForm)
    if (commentAdded.author.id !== viewer?.id) markFresh(commentAdded.id)
    addComment(commentAdded)
  })

  return (
    <section className="comments" aria-labelledby={headingId}>
      <h2 className="comments__title" id={headingId}>
        {countLabel(count.data)}
      </h2>
      {comments.isPending ? (
        <Loading label="Loading comments…" />
      ) : !comments.data ? (
        <ErrorMessage error={comments.error} />
      ) : (
        <>
          {allNodes(comments.data).length > 0 && (
            <ol className="comment-list">
              {allNodes(comments.data).map((comment) => (
                <CommentEntry key={comment.id} post={postId} comment={comment} isAuthor={comment.author.id === viewer?.id} isFresh={freshIds.has(comment.id)} />
              ))}
            </ol>
          )}
          <LoadMore
            label="Show more comments"
            hasNextPage={comments.hasNextPage}
            isFetchingNextPage={comments.isFetchingNextPage}
            fetchNextPage={comments.fetchNextPage}
            error={comments.isFetchNextPageError ? comments.error : null}
          />
        </>
      )}
      {viewer ? (
        <CommentForm post={postId} />
      ) : (
        <p className="comments__prompt">
          <Link to={ROUTES.LOGIN} state={{ from: location.pathname } satisfies FromLocationState}>
            Log in
          </Link>{' '}
          to join the discussion.
        </p>
      )}
    </section>
  )
}
