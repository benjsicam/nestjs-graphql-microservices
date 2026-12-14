import type { ReactNode } from 'react'
import { Link } from 'react-router'

import { postPath, userPath } from '../app/routes.constants'
import { DateTime } from '../ui/DateTime'
import { excerpt } from './excerpt'
import type { PostSummary } from './posts.queries'

interface PostListProps {
  posts: PostSummary[]
  /** Posts that arrived live, which the list marks as they appear */
  freshIds?: ReadonlySet<string>
  /** Whether to name each post's author (not on a list of one author's posts) */
  showAuthor?: boolean
  empty: ReactNode
}

export const PostList = ({ posts, freshIds, showAuthor = true, empty }: PostListProps) => {
  if (posts.length === 0) return <div className="empty">{empty}</div>

  return (
    <ol className="post-list">
      {posts.map((post) => (
        <li key={post.id} className={['post-list__item', freshIds?.has(post.id) && 'is-fresh'].filter(Boolean).join(' ')}>
          <article>
            <h2 className="post-list__title">
              <Link to={postPath(post.id)}>{post.title}</Link>
            </h2>
            <p className="byline">
              {showAuthor && (
                <>
                  <Link to={userPath(post.author.id)}>{post.author.name}</Link>,{' '}
                </>
              )}
              <DateTime value={post.createdAt} />
              {!post.published && <span className="badge">Draft</span>}
            </p>
            <p className="post-list__excerpt">{excerpt(post.body)}</p>
          </article>
        </li>
      ))}
    </ol>
  )
}
