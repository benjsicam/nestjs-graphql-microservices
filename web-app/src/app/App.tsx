import { useState } from 'react'
import { QueryClientProvider } from '@tanstack/react-query'
import { RouterProvider, type createBrowserRouter } from 'react-router'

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
