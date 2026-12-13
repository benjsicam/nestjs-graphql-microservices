import { useId, useState, type FormEvent } from 'react'
import { useInfiniteQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useSearchParams } from 'react-router'

import { ROUTES, SEARCH_PARAMS } from '../app/routes.constants'
import { useSession } from '../auth/session'
import { allNodes, prependNode } from '../graphql/connections'
import { useSubscription } from '../graphql/use-subscription'
import { Button } from '../ui/Button'
import { BUTTON_VARIANTS } from '../ui/button.constants'
import { ErrorMessage, Loading } from '../ui/Feedback'
import { LoadMore } from '../ui/LoadMore'
import { useDocumentTitle } from '../ui/use-document-title'
import { useFreshIds } from '../ui/use-fresh-ids'
import { PostList } from './PostList'
import { POST_ADDED } from './posts.operations'
import { feedQuery } from './posts.queries'

const SearchForm = ({ q, onSearch }: { q: string; onSearch: (q: string) => void }) => {
  const inputId = useId()
  const [search, setSearch] = useState(q)

  const submit = (event: FormEvent) => {
    event.preventDefault()
    onSearch(search.trim())
  }

  return (
    <form className="search" role="search" onSubmit={submit}>
      <label className="visually-hidden" htmlFor={inputId}>
        Search post titles
      </label>
      <input id={inputId} className="field__input" type="search" placeholder="Search titles" value={search} onChange={(event) => setSearch(event.target.value)} />
      <Button type="submit" variant={BUTTON_VARIANTS.QUIET}>
        Search
      </Button>
    </form>
  )
}

/** The published posts, newest first. New posts appear as they are published, unless the list is a search's. */
export const FeedPage = () => {
  const [searchParams, setSearchParams] = useSearchParams()
  const q = searchParams.get(SEARCH_PARAMS.QUERY) ?? ''
  const { viewer } = useSession()
  const queryClient = useQueryClient()
  const [freshIds, markFresh] = useFreshIds()
  const feed = useInfiniteQuery(feedQuery(q))

  useDocumentTitle(q ? `Posts about “${q}”` : undefined)

  useSubscription(
    POST_ADDED,
    {},
    ({ postAdded }) => {
      // Every new post is announced, drafts included: the feed shows the published ones
      if (!postAdded.published) return

      markFresh(postAdded.id)
      queryClient.setQueryData(feedQuery(q).queryKey, (data) => prependNode(data, postAdded))
    },
    !q
  )

  return (
    <section>
      <header className="feed-header">
        <h1 className="page-title">{q ? `Posts about “${q}”` : 'Latest posts'}</h1>
        <SearchForm key={q} q={q} onSearch={(value) => setSearchParams(value ? { [SEARCH_PARAMS.QUERY]: value } : {})} />
      </header>

      {feed.isPending ? (
        <Loading label="Loading posts…" />
      ) : !feed.data ? (
        <ErrorMessage error={feed.error} />
      ) : (
        <>
          <PostList
            posts={allNodes(feed.data)}
            freshIds={freshIds}
            empty={
              q ? (
                <p>No post title mentions “{q}”.</p>
              ) : (
                <p>Nothing published yet. {viewer ? <Link to={ROUTES.NEW_POST}>Write the first post</Link> : <Link to={ROUTES.SIGNUP}>Sign up to write the first post</Link>}.</p>
              )
            }
          />
          <LoadMore
            label="Show older posts"
            hasNextPage={feed.hasNextPage}
            isFetchingNextPage={feed.isFetchingNextPage}
            fetchNextPage={feed.fetchNextPage}
            error={feed.isFetchNextPageError ? feed.error : null}
          />
        </>
      )}
    </section>
  )
}
