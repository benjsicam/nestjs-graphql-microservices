import type { FormEvent } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router'

import { ROUTES } from '../app/routes.constants'
import { ERROR_CODES, hasErrorCode } from '../graphql/errors'
import { Button } from '../ui/Button'
import { ErrorMessage } from '../ui/Feedback'
import { Field } from '../ui/Field'
import { FormPage } from '../ui/FormPage'
import { useForm } from '../ui/use-form'
import type { FromLocationState } from './RequireAuth'
import { useLogin, useSession } from './session'
import { EMAIL_MAX_LENGTH } from '../app/limits.constants'

/** What a page that sends the user to log in tells the login page. */
export interface LoginLocationState extends FromLocationState {
  /** The account was just created, but logging in with it failed */
  signedUp?: boolean
}

export const LoginPage = () => {
  const { viewer } = useSession()
  const navigate = useNavigate()
  const state = useLocation().state as LoginLocationState | null
  const from = state?.from ?? ROUTES.HOME
  const login = useLogin()
  const { values, field } = useForm({ email: '', password: '' })

  if (viewer && !login.isSuccess) return <Navigate to={ROUTES.HOME} replace />

  const submit = (event: FormEvent) => {
    event.preventDefault()
    login.mutate(values, { onSuccess: () => navigate(from, { replace: true }) })
  }

  return (
    <FormPage
      title="Log in"
      intro={state?.signedUp ? 'Your account is ready. Log in with it to start.' : undefined}
      footer={
        <>
          <p>
            <Link to={ROUTES.FORGOT_PASSWORD}>Forgot your password?</Link>
          </p>
          <p>
            New here? <Link to={ROUTES.SIGNUP}>Create an account</Link>
          </p>
        </>
      }
    >
      <form className="form" onSubmit={submit}>
        <Field label="Email" type="email" maxLength={EMAIL_MAX_LENGTH} autoComplete="email" required {...field('email')} />
        <Field label="Password" type="password" autoComplete="current-password" required {...field('password')} />
        {hasErrorCode(login.error, ERROR_CODES.BAD_USER_INPUT) ? (
          <p className="feedback feedback--error" role="alert">
            That email and password don't match an account. Check them and try again.
          </p>
        ) : (
          <ErrorMessage error={login.error} />
        )}
        <Button type="submit" busy={login.isPending} busyLabel="Logging in…">
          Log in
        </Button>
      </form>
    </FormPage>
  )
}
