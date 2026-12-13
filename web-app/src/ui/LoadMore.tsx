import { Button } from './Button'
import { BUTTON_VARIANTS } from './button.constants'
import { ErrorMessage } from './Feedback'

interface LoadMoreProps {
  hasNextPage: boolean
  isFetchingNextPage: boolean
  fetchNextPage: () => unknown
  error?: unknown
  label: string
}

/** Loads the next page of a list, while there is one. */
export const LoadMore = ({ hasNextPage, isFetchingNextPage, fetchNextPage, error, label }: LoadMoreProps) => (
  <div className="load-more">
    <ErrorMessage error={error} />
    {hasNextPage && (
      <Button variant={BUTTON_VARIANTS.QUIET} busy={isFetchingNextPage} busyLabel="Loading…" onClick={() => fetchNextPage()}>
        {label}
      </Button>
    )}
  </div>
)
