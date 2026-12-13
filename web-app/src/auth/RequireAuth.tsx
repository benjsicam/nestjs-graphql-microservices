import { Navigate, Outlet, useLocation } from 'react-router'

import { ROUTES } from '../app/routes.constants'
import { Button } from '../ui/Button'
import { ErrorMessage, Loading } from '../ui/Feedback'
import { useSession } from './session'

/** The location a page sent the user from to log in, where logging in takes them back. */
export interface FromLocationState {
  from?: string
}

/** Shows its pages only to a signed-in user, and sends anyone else to log in, then back. */
export const RequireAuth = () => {
  const { viewer, isPending, error, retry } = useSession()
  const location = useLocation()

  if (isPending) return <Loading />

  // The gateway could not tell who is signed in: that is no reason to ask the user to log in again
  if (error) {
    return (
      <div className="form">
        <ErrorMessage error={error} />
        <Button onClick={retry}>Try again</Button>
      </div>
    )
  }

  if (!viewer) return <Navigate to={ROUTES.LOGIN} replace state={{ from: `${location.pathname}${location.search}${location.hash}` } satisfies FromLocationState} />

  return <Outlet />
}
