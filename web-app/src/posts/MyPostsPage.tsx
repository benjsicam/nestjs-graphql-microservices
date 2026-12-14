import { useInfiniteQuery } from '@tanstack/react-query'
import { Link } from 'react-router'

import { ROUTES } from '../app/routes.constants'
import { allNodes } from '../graphql/connections'
import { ErrorMessage, Loading } from '../ui/Feedback'
import { LoadMore } from '../ui/LoadMore'
import { useDocumentTitle } from '../ui/use-document-title'
import { PostList } from './PostList'
import { myPostsQuery } from './posts.queries'

/** The signed-in user's posts, drafts included. */
export const MyPostsPage = () => {
  const posts = useInfiniteQuery(myPostsQuery())

  useDocumentTitle('Your posts')

  return (
    <section>
      <header className="page-header">
        <h1 className="page-title">Your posts</h1>
        <Link className="button button--primary" to={ROUTES.NEW_POST}>
          Write a post
        </Link>
      </header>
      {posts.isPending ? (
        <Loading label="Loading your posts…" />
      ) : !posts.data ? (
        <ErrorMessage error={posts.error} />
      ) : (
        <>
          <PostList posts={allNodes(posts.data)} showAuthor={false} empty={<p>You haven't written anything yet. Drafts you save show up here too.</p>} />
          <LoadMore
            label="Show older posts"
            hasNextPage={posts.hasNextPage}
            isFetchingNextPage={posts.isFetchingNextPage}
            fetchNextPage={posts.fetchNextPage}
            error={posts.isFetchNextPageError ? posts.error : null}
          />
        </>
      )}
    </section>
  )
}
