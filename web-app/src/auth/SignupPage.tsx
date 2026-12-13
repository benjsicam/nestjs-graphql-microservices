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
import { useLogin, useSession } from './session'

export const SignupPage = () => {
  const { viewer } = useSession()
  const navigate = useNavigate()
  const login = useLogin()
  const { values, field } = useForm({ name: '', email: '', password: '', age: '' })

  // Signing up creates the account; logging in with the same credentials starts the session
  const signup = useMutation({
    mutationFn: async () => {
      const { name, email, password, age } = values

      await request(SIGNUP, { data: { name, email, password, age: age ? Number(age) : null } })
      await login.mutateAsync({ email, password })
    },
    onSuccess: () => navigate(ROUTES.HOME, { replace: true })
  })

  if (viewer && !signup.isPending && !signup.isSuccess) return <Navigate to={ROUTES.HOME} replace />

  const submit = (event: FormEvent) => {
    event.preventDefault()
    signup.mutate()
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
        <Field label="Name" autoComplete="name" required {...field('name')} />
        <Field label="Email" type="email" autoComplete="email" required {...field('email')} />
        <Field label="Password" type="password" autoComplete="new-password" minLength={PASSWORD_MIN_LENGTH} required hint={`At least ${PASSWORD_MIN_LENGTH} characters.`} {...field('password')} />
        <Field label="Age" type="number" inputMode="numeric" min={0} hint="Optional." {...field('age')} />
        <ErrorMessage error={signup.error} />
        <Button type="submit" busy={signup.isPending} busyLabel="Creating your account…">
          Create account
        </Button>
      </form>
    </FormPage>
  )
}
