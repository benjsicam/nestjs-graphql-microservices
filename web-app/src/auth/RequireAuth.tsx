import { Navigate, Outlet, useLocation } from 'react-router'

import { ROUTES } from '../app/routes.constants'
import { Loading } from '../ui/Feedback'
import { useSession } from './session'

/** The location a page sent the user from to log in, where logging in takes them back. */
export interface FromLocationState {
  from?: string
}

/** Shows its pages only to a signed-in user, and sends anyone else to log in, then back. */
export const RequireAuth = () => {
  const { viewer, isPending } = useSession()
  const location = useLocation()

  if (isPending) return <Loading />

  if (!viewer) return <Navigate to={ROUTES.LOGIN} replace state={{ from: `${location.pathname}${location.search}` } satisfies FromLocationState} />

  return <Outlet />
}
