import type { FormEvent } from 'react'
import { useMutation } from '@tanstack/react-query'
import { Link, useSearchParams } from 'react-router'

import { ROUTES, SEARCH_PARAMS } from '../app/routes.constants'
import { request } from '../graphql/client'
import { Button } from '../ui/Button'
import { ErrorMessage, SuccessMessage } from '../ui/Feedback'
import { Field } from '../ui/Field'
import { FormPage } from '../ui/FormPage'
import { useForm } from '../ui/use-form'
import { PASSWORD_MIN_LENGTH } from './auth.constants'
import { RESET_PASSWORD } from './auth.operations'
import { PASSWORD_MAX_LENGTH } from '../app/limits.constants'

/** Where the password reset link in the mail leads, with its token in the query. */
export const ResetPasswordPage = () => {
  const [searchParams] = useSearchParams()
  const token = searchParams.get(SEARCH_PARAMS.RESET_TOKEN) ?? ''
  const { values, field } = useForm({ newPassword: '', confirmPassword: '' })
  const resetPassword = useMutation({ mutationFn: () => request(RESET_PASSWORD, { data: { token, ...values } }) })
  const mismatch = values.confirmPassword !== '' && values.newPassword !== values.confirmPassword

  const submit = (event: FormEvent) => {
    event.preventDefault()
    resetPassword.mutate()
  }

  if (!token) {
    return (
      <FormPage title="Choose a new password">
        <p className="feedback feedback--error" role="alert">
          This link has no reset token. Open the link from the mail again, or <Link to={ROUTES.FORGOT_PASSWORD}>ask for a new one</Link>.
        </p>
      </FormPage>
    )
  }

  return (
    <FormPage title="Choose a new password" intro="Setting a new password logs you out everywhere.">
      {resetPassword.isSuccess ? (
        <SuccessMessage>
          Your password is changed. <Link to={ROUTES.LOGIN}>Log in</Link> with your new password.
        </SuccessMessage>
      ) : (
        <form className="form" onSubmit={submit}>
          <Field
            label="New password"
            type="password"
            autoComplete="new-password"
            minLength={PASSWORD_MIN_LENGTH}
            maxLength={PASSWORD_MAX_LENGTH}
            required
            hint={`At least ${PASSWORD_MIN_LENGTH} characters.`}
            {...field('newPassword')}
          />
          <Field
            label="Confirm new password"
            type="password"
            autoComplete="new-password"
            required
            aria-invalid={mismatch || undefined}
            hint={mismatch ? 'The passwords differ.' : undefined}
            {...field('confirmPassword')}
          />
          <ErrorMessage error={resetPassword.error} />
          <Button type="submit" busy={resetPassword.isPending} busyLabel="Saving…" disabled={mismatch}>
            Set new password
          </Button>
        </form>
      )}
    </FormPage>
  )
}
