import type { FormEvent } from 'react'
import { useMutation } from '@tanstack/react-query'
import { Link, Navigate, useNavigate } from 'react-router'

import { ROUTES } from '../app/routes.constants'
import { request } from '../graphql/client'
import { Button } from '../ui/Button'
import { ErrorMessage } from '../ui/Feedback'
import { Field } from '../ui/Field'
import { FormPage } from '../ui/FormPage'
import { useForm } from '../ui/use-form'
import { PASSWORD_MIN_LENGTH } from './auth.constants'
import { SIGNUP } from './auth.operations'
import type { LoginLocationState } from './LoginPage'
import { useLogin, useSession } from './session'
import { AGE_MAX, EMAIL_MAX_LENGTH, NAME_MAX_LENGTH, PASSWORD_MAX_LENGTH } from '../app/limits.constants'

export const SignupPage = () => {
  const { viewer } = useSession()
  const navigate = useNavigate()
  const login = useLogin()
  const { values, field } = useForm({ name: '', email: '', password: '', age: '' })

  // Signing up creates the account; logging in with the same credentials starts the session. Should that fail, the
  // account still exists, so the user goes on to log in rather than sign up again (their email would be taken).
  const signup = useMutation({
    mutationFn: ({ name, email, password, age }: typeof values) => request(SIGNUP, { data: { name, email, password, age: age ? Number(age) : null } }),
    // The credentials the account was created with, whatever the form holds by now
    onSuccess: (_data, { email, password }) =>
      login.mutate(
        { email, password },
        {
          onSuccess: () => navigate(ROUTES.HOME, { replace: true }),
          onError: () => navigate(ROUTES.LOGIN, { replace: true, state: { signedUp: true } satisfies LoginLocationState })
        }
      )
  })

  const busy = signup.isPending || login.isPending

  if (viewer && !busy && !login.isSuccess) return <Navigate to={ROUTES.HOME} replace />

  const submit = (event: FormEvent) => {
    event.preventDefault()
    signup.mutate(values)
  }

  return (
    <FormPage
      title="Create an account"
      intro="Write posts and join the discussion under them."
      footer={
        <p>
          Already have an account? <Link to={ROUTES.LOGIN}>Log in</Link>
        </p>
      }
    >
      <form className="form" onSubmit={submit}>
        <Field label="Name" maxLength={NAME_MAX_LENGTH} autoComplete="name" required {...field('name')} />
        <Field label="Email" type="email" maxLength={EMAIL_MAX_LENGTH} autoComplete="email" required {...field('email')} />
        <Field
          label="Password"
          type="password"
          autoComplete="new-password"
          minLength={PASSWORD_MIN_LENGTH}
          maxLength={PASSWORD_MAX_LENGTH}
          required
          hint={`At least ${PASSWORD_MIN_LENGTH} characters.`}
          {...field('password')}
        />
        <Field label="Age" type="number" inputMode="numeric" min={0} max={AGE_MAX} hint="Optional." {...field('age')} />
        <ErrorMessage error={signup.error} />
        <Button type="submit" busy={busy} busyLabel="Creating your account…">
          Create account
        </Button>
      </form>
    </FormPage>
  )
}
