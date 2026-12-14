import '@testing-library/jest-dom/vitest'

import { cleanup } from '@testing-library/react'
import { afterEach, vi } from 'vitest'

// Subscriptions go to an in-memory fake, which tests publish events to (see fake-subscriptions.ts)
vi.mock('../graphql/subscriptions', () => import('./fake-subscriptions'))

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})
