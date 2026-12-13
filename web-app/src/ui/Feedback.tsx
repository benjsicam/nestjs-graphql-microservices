import type { ReactNode } from 'react'

import { errorMessage } from '../graphql/errors'

/** The message of a failed request, announced to screen readers as it appears. */
export const ErrorMessage = ({ error }: { error: unknown }) =>
  error ? (
    <p className="feedback feedback--error" role="alert">
      {errorMessage(error)}
    </p>
  ) : null

/** Confirms that an action worked. */
export const SuccessMessage = ({ children }: { children: ReactNode }) => (
  <p className="feedback feedback--success" role="status">
    {children}
  </p>
)

export const Loading = ({ label = 'Loading…' }: { label?: string }) => (
  <p className="loading" role="status">
    {label}
  </p>
)
