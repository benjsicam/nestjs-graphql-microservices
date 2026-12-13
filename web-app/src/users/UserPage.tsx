import { useInfiniteQuery } from '@tanstack/react-query'
import { useParams } from 'react-router'

import { allNodes } from '../graphql/connections'
import { ERROR_CODES, hasErrorCode } from '../graphql/errors'
import { PostList } from '../posts/PostList'
import { DateTime } from '../ui/DateTime'
import { ErrorMessage, Loading } from '../ui/Feedback'
import { LoadMore } from '../ui/LoadMore'
import { useDocumentTitle } from '../ui/use-document-title'
import { userProfileQuery } from './users.queries'

/** A user's page: who they are and what they have published. */
export const UserPage = () => {
  const { id = '' } = useParams()
  const profile = useInfiniteQuery(userProfileQuery(id))
  const user = profile.data?.pages[0].user

  useDocumentTitle(user?.name)

  if (profile.isPending) return <Loading />

  if (!user) {
    return hasErrorCode(profile.error, ERROR_CODES.NOT_FOUND) ? (
      <section className="empty">
        <h1 className="page-title">User not found</h1>
        <p>The account may have been deleted.</p>
      </section>
    ) : (
      <ErrorMessage error={profile.error} />
    )
  }

  return (
    <section>
      <header className="page-header page-header--stacked">
        <h1 className="page-title">{user.name}</h1>
        <p className="byline">
          Writing here since <DateTime value={user.createdAt} />
        </p>
      </header>
      <PostList posts={allNodes(profile.data)} showAuthor={false} empty={<p>{user.name} hasn't published anything yet.</p>} />
      <LoadMore
        label="Show older posts"
        hasNextPage={profile.hasNextPage}
        isFetchingNextPage={profile.isFetchingNextPage}
        fetchNextPage={profile.fetchNextPage}
        error={profile.isFetchNextPageError ? profile.error : null}
      />
    </section>
  )
}
