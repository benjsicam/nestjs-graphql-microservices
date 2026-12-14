import type { ReactNode } from 'react'

import { useDocumentTitle } from './use-document-title'

interface FormPageProps {
  title: string
  intro?: ReactNode
  children: ReactNode
  footer?: ReactNode
}

/** A page that is one short form: signing up, logging in, resetting a password. */
export const FormPage = ({ title, intro, children, footer }: FormPageProps) => {
  useDocumentTitle(title)

  return (
    <section className="form-page">
      <h1 className="page-title">{title}</h1>
      {intro && <p className="form-page__intro">{intro}</p>}
      {children}
      {footer && <div className="form-page__footer">{footer}</div>}
    </section>
  )
}
