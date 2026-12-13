import { render } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, parsePath } from 'react-router'

import { App } from '../app/App'
import { routes } from '../app/routes'

/** Renders the whole app at a path, in memory, with a fresh cache. */
export const renderApp = (path: string, state?: unknown) => {
  const router = createMemoryRouter(routes, { initialEntries: [{ ...parsePath(path), state }] })
  const user = userEvent.setup()

  return { ...render(<App router={router} />), router, user }
}
