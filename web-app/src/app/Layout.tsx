import { Link, NavLink, Outlet } from 'react-router'

import { useLogout, useSession } from '../auth/session'
import { Button } from '../ui/Button'
import { ErrorMessage } from '../ui/Feedback'
import { BUTTON_VARIANTS } from '../ui/button.constants'
import { APP_NAME } from './app.constants'
import { ROUTES } from './routes.constants'

const Navigation = () => {
  const { viewer, isPending } = useSession()
  const logout = useLogout()

  if (isPending) return null

  return (
    <nav className="site-nav" aria-label="Main">
      <NavLink to={ROUTES.HOME} end>
        Posts
      </NavLink>
      {viewer ? (
        <>
          <NavLink to={ROUTES.NEW_POST}>Write</NavLink>
          <NavLink to={ROUTES.MY_POSTS}>Your posts</NavLink>
          <NavLink to={ROUTES.ACCOUNT}>{viewer.name}</NavLink>
          <Button variant={BUTTON_VARIANTS.QUIET} busy={logout.isPending} busyLabel="Logging out…" onClick={() => logout.mutate()}>
            Log out
          </Button>
          <ErrorMessage error={logout.error} />
        </>
      ) : (
        <>
          <NavLink to={ROUTES.LOGIN}>Log in</NavLink>
          <NavLink className="site-nav__cta" to={ROUTES.SIGNUP}>
            Sign up
          </NavLink>
        </>
      )}
    </nav>
  )
}

/** The frame of every page: the header with the navigation, and the page in a reading column. */
export const Layout = () => (
  <>
    <a className="skip-link" href="#main">
      Skip to content
    </a>
    <header className="site-header">
      <Link className="wordmark" to={ROUTES.HOME}>
        {APP_NAME}
      </Link>
      <Navigation />
    </header>
    <main className="site-main" id="main">
      <Outlet />
    </main>
  </>
)
