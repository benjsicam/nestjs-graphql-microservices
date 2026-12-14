import { hashKey, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Navigate, useNavigate, useParams } from 'react-router'

import { postPath } from '../app/routes.constants'
import { useSession } from '../auth/session'
import { request } from '../graphql/client'
import { ErrorMessage, Loading } from '../ui/Feedback'
import { useDocumentTitle } from '../ui/use-document-title'
import { PostForm, type PostDraft } from './PostForm'
import { CREATE_POST, UPDATE_POST } from './posts.operations'
import { POSTS_QUERY_KEYS, postQuery, type PostSummary } from './posts.queries'

/** After a post is saved: it shows on its page at once, and every list loads again. */
const useShowSavedPost = () => {
  const queryClient = useQueryClient()
  const navigate = useNavigate()

  return (post: PostSummary | null | undefined) => {
    if (!post) return

    const { queryKey } = postQuery(post.id)

    queryClient.setQueryData(queryKey, post)
    void queryClient.invalidateQueries({ queryKey: POSTS_QUERY_KEYS.all, predicate: (query) => query.queryHash !== hashKey(queryKey) })
    navigate(postPath(post.id))
  }
}

export const NewPostPage = () => {
  const showSavedPost = useShowSavedPost()
  const createPost = useMutation({
    mutationFn: (data: PostDraft) => request(CREATE_POST, { data }),
    onSuccess: ({ createPost }) => showSavedPost(createPost.post)
  })

  useDocumentTitle('Write a post')

  return (
    <section>
      <h1 className="page-title">Write a post</h1>
      <PostForm submitLabel="Publish" busy={createPost.isPending} error={createPost.error} onSubmit={(data) => createPost.mutate(data)} />
    </section>
  )
}

export const EditPostPage = () => {
  const { id = '' } = useParams()
  const { viewer } = useSession()
  const post = useQuery(postQuery(id))
  const showSavedPost = useShowSavedPost()
  const updatePost = useMutation({
    mutationFn: (data: PostDraft) => request(UPDATE_POST, { id, data }),
    onSuccess: ({ updatePost }) => showSavedPost(updatePost.post)
  })

  useDocumentTitle(post.data ? `Edit “${post.data.title}”` : 'Edit post')

  if (post.isPending) return <Loading label="Loading the post…" />

  if (post.isError) return <ErrorMessage error={post.error} />

  // Only the author may edit a post (the gateway refuses anyone else)
  if (post.data.author.id !== viewer?.id) return <Navigate to={postPath(id)} replace />

  return (
    <section>
      <h1 className="page-title">Edit post</h1>
      <PostForm initial={post.data} submitLabel={post.data.published ? 'Save changes' : 'Publish'} busy={updatePost.isPending} error={updatePost.error} onSubmit={(data) => updatePost.mutate(data)} />
    </section>
  )
}
