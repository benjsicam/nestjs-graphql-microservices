import type { FormEvent } from 'react'
import { useMutation } from '@tanstack/react-query'
import { Link } from 'react-router'

import { ROUTES } from '../app/routes.constants'
import { request } from '../graphql/client'
import { Button } from '../ui/Button'
import { ErrorMessage, SuccessMessage } from '../ui/Feedback'
import { Field } from '../ui/Field'
import { FormPage } from '../ui/FormPage'
import { useForm } from '../ui/use-form'
import { FORGOT_PASSWORD } from './auth.operations'
import { EMAIL_MAX_LENGTH } from '../app/limits.constants'

export const ForgotPasswordPage = () => {
  const { values, field } = useForm({ email: '' })
  const forgotPassword = useMutation({ mutationFn: () => request(FORGOT_PASSWORD, { data: values }) })

  const submit = (event: FormEvent) => {
    event.preventDefault()
    forgotPassword.mutate()
  }

  return (
    <FormPage
      title="Reset your password"
      intro="Enter the email of your account, and we'll mail you a link to choose a new password."
      footer={
        <p>
          Remembered it? <Link to={ROUTES.LOGIN}>Log in</Link>
        </p>
      }
    >
      {forgotPassword.isSuccess ? (
        // The gateway answers the same whether the email has an account or not
        <SuccessMessage>If {values.email} has an account, a reset link is on its way. It works once, for a limited time.</SuccessMessage>
      ) : (
        <form className="form" onSubmit={submit}>
          <Field label="Email" type="email" maxLength={EMAIL_MAX_LENGTH} autoComplete="email" required {...field('email')} />
          <ErrorMessage error={forgotPassword.error} />
          <Button type="submit" busy={forgotPassword.isPending} busyLabel="Sending…">
            Send reset link
          </Button>
        </form>
      )}
    </FormPage>
  )
}
