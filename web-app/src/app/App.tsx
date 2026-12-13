import { useState } from 'react'
import { QueryClientProvider } from '@tanstack/react-query'
import type { createBrowserRouter } from 'react-router'
// The DOM's RouterProvider, which commits navigations made with flushSync at once (see useLogout)
import { RouterProvider } from 'react-router/dom'

import { endSession } from '../auth/session'
import { createQueryClient } from '../graphql/query-client'

type Router = ReturnType<typeof createBrowserRouter>

/** The app's data cache and pages. The router is given, so that tests can render the pages in memory. */
export const App = ({ router }: { router: Router }) => {
  const [queryClient] = useState(() => createQueryClient(endSession))

  return (
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  )
}
