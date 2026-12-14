import { useEffect } from 'react'

import { APP_NAME } from '../app/app.constants'

/** Names the page in the browser's tab and history. */
export const useDocumentTitle = (title?: string): void => {
  useEffect(() => {
    document.title = title ? `${title} | ${APP_NAME}` : APP_NAME
  }, [title])
}
