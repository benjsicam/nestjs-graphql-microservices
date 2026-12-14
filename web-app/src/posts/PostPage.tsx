import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate, useParams } from 'react-router'

import { editPostPath, ROUTES, userPath } from '../app/routes.constants'
import { useSession } from '../auth/session'
import { CommentsSection } from '../comments/CommentsSection'
import { request } from '../graphql/client'
import { ERROR_CODES, hasErrorCode } from '../graphql/errors'
import { Button } from '../ui/Button'
import { BUTTON_VARIANTS } from '../ui/button.constants'
import { DateTime } from '../ui/DateTime'
import { ErrorMessage, Loading } from '../ui/Feedback'
import { useDocumentTitle } from '../ui/use-document-title'
import { DELETE_POST } from './posts.operations'
import { POSTS_QUERY_KEYS, postQuery } from './posts.queries'

/** Deletes a post, after a second press that confirms it. */
const DeletePost = ({ id }: { id: string }) => {
  const [confirming, setConfirming] = useState(false)
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const deletePost = useMutation({
    mutationFn: () => request(DELETE_POST, { id }),
    onSuccess: () => {
      queryClient.removeQueries({ queryKey: postQuery(id).queryKey })
      void queryClient.invalidateQueries({ queryKey: POSTS_QUERY_KEYS.all })
      navigate(ROUTES.MY_POSTS, { replace: true })
    }
  })

  if (!confirming) {
    return (
      <Button variant={BUTTON_VARIANTS.QUIET} onClick={() => setConfirming(true)}>
        Delete
      </Button>
    )
  }

  return (
    <span className="confirm">
      <span>Delete this post and its comments?</span>
      <Button variant={BUTTON_VARIANTS.DANGER} busy={deletePost.isPending} busyLabel="Deleting…" onClick={() => deletePost.mutate()}>
        Delete post
      </Button>
      <Button variant={BUTTON_VARIANTS.QUIET} disabled={deletePost.isPending} onClick={() => setConfirming(false)}>
        Keep it
      </Button>
      <ErrorMessage error={deletePost.error} />
    </span>
  )
}

export const PostPage = () => {
  const { id = '' } = useParams()
  const { viewer } = useSession()
  const post = useQuery(postQuery(id))

  useDocumentTitle(post.data?.title)

  if (post.isPending) return <Loading label="Loading the post…" />

  if (post.isError) {
    return hasErrorCode(post.error, ERROR_CODES.NOT_FOUND) ? (
      <section className="empty">
        <h1 className="page-title">Post not found</h1>
        <p>
          It may have been deleted. <Link to={ROUTES.HOME}>See the latest posts</Link>.
        </p>
      </section>
    ) : (
      <ErrorMessage error={post.error} />
    )
  }

  const { title, body, published, createdAt, updatedAt, author } = post.data
  const isAuthor = viewer?.id === author.id

  return (
    <>
      <article className="post">
        <header className="post__header">
          <h1 className="post__title">{title}</h1>
          <p className="byline">
            <Link to={userPath(author.id)}>{author.name}</Link>, <DateTime value={createdAt} />
            {updatedAt !== createdAt && (
              <>
                {' '}
                (edited <DateTime value={updatedAt} />)
              </>
            )}
            {!published && <span className="badge">Draft</span>}
          </p>
          {isAuthor && (
            <div className="post__actions">
              <Link className="button button--quiet" to={editPostPath(id)}>
                Edit
              </Link>
              <DeletePost id={id} />
            </div>
          )}
        </header>
        <div className="post__body">
          {body.split(/\n{2,}/).map((paragraph, index) => (
            <p key={index}>{paragraph}</p>
          ))}
        </div>
      </article>
      <CommentsSection postId={id} />
    </>
  )
}
