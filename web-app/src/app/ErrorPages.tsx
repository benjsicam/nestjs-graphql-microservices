import { Link, isRouteErrorResponse, useRouteError } from 'react-router'

import { useDocumentTitle } from '../ui/use-document-title'
import { ROUTES } from './routes.constants'

export const NotFoundPage = () => {
  useDocumentTitle('Page not found')

  return (
    <section className="empty">
      <h1 className="page-title">Page not found</h1>
      <p>
        Nothing lives at this address. <Link to={ROUTES.HOME}>See the latest posts</Link>.
      </p>
    </section>
  )
}

/** What a page that failed to render shows instead. */
export const RouteErrorPage = () => {
  const error = useRouteError()

  if (isRouteErrorResponse(error) && error.status === 404) return <NotFoundPage />

  return (
    <section className="empty" role="alert">
      <h1 className="page-title">This page stopped working</h1>
      <p>
        Reload it to try again, or <Link to={ROUTES.HOME}>go to the latest posts</Link>.
      </p>
    </section>
  )
}
