import { useId, useState, type FormEvent, type ReactNode } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from 'react-router'

import { ROUTES } from '../app/routes.constants'
import { PASSWORD_MIN_LENGTH } from '../auth/auth.constants'
import { LOGOUT } from '../auth/auth.operations'
import { endSession, useSession, useSetViewer, type Viewer } from '../auth/session'
import { request } from '../graphql/client'
import { Button } from '../ui/Button'
import { BUTTON_VARIANTS } from '../ui/button.constants'
import { ErrorMessage, SuccessMessage } from '../ui/Feedback'
import { Field } from '../ui/Field'
import { useDocumentTitle } from '../ui/use-document-title'
import { useForm } from '../ui/use-form'
import { DELETE_ACCOUNT, UPDATE_EMAIL, UPDATE_PASSWORD, UPDATE_PROFILE } from './account.operations'
import { AGE_MAX, EMAIL_MAX_LENGTH, NAME_MAX_LENGTH, PASSWORD_MAX_LENGTH } from '../app/limits.constants'

const AccountSection = ({ title, intro, children }: { title: string; intro?: ReactNode; children: ReactNode }) => {
  const headingId = useId()

  return (
    <section className="account-section" aria-labelledby={headingId}>
      <h2 className="account-section__title" id={headingId}>
        {title}
      </h2>
      {intro && <p className="account-section__intro">{intro}</p>}
      {children}
    </section>
  )
}

const ProfileForm = ({ viewer }: { viewer: Viewer }) => {
  const setViewer = useSetViewer()
  const { values, field } = useForm({ name: viewer.name, age: viewer.age?.toString() ?? '' })
  const updateProfile = useMutation({
    mutationFn: () => request(UPDATE_PROFILE, { data: { name: values.name, age: values.age ? Number(values.age) : null } }),
    onSuccess: ({ updateProfile }) => updateProfile.user && setViewer(updateProfile.user)
  })

  const submit = (event: FormEvent) => {
    event.preventDefault()
    updateProfile.mutate()
  }

  return (
    <form className="form" onSubmit={submit}>
      <Field label="Name" maxLength={NAME_MAX_LENGTH} autoComplete="name" required {...field('name')} />
      <Field label="Age" type="number" inputMode="numeric" min={0} max={AGE_MAX} hint="Optional." {...field('age')} />
      <ErrorMessage error={updateProfile.error} />
      {updateProfile.isSuccess && <SuccessMessage>Profile saved.</SuccessMessage>}
      <Button type="submit" busy={updateProfile.isPending} busyLabel="Saving…">
        Save profile
      </Button>
    </form>
  )
}

const EmailForm = ({ viewer }: { viewer: Viewer }) => {
  const setViewer = useSetViewer()
  const { values, field, setValues } = useForm({ email: viewer.email, currentPassword: '' })
  const updateEmail = useMutation({
    mutationFn: () => request(UPDATE_EMAIL, { data: values }),
    onSuccess: ({ updateEmail }) => {
      if (updateEmail.user) setViewer(updateEmail.user)
      setValues((current) => ({ ...current, currentPassword: '' }))
    }
  })

  const submit = (event: FormEvent) => {
    event.preventDefault()
    updateEmail.mutate()
  }

  return (
    <form className="form" onSubmit={submit}>
      <Field label="Email" type="email" maxLength={EMAIL_MAX_LENGTH} autoComplete="email" required {...field('email')} />
      <Field label="Current password" type="password" autoComplete="current-password" required {...field('currentPassword')} />
      <ErrorMessage error={updateEmail.error} />
      {updateEmail.isSuccess && <SuccessMessage>Email changed. Your other devices are logged out.</SuccessMessage>}
      <Button type="submit" busy={updateEmail.isPending} busyLabel="Saving…">
        Change email
      </Button>
    </form>
  )
}

const PasswordForm = () => {
  const { values, field, reset } = useForm({ currentPassword: '', newPassword: '', confirmPassword: '' })
  const mismatch = values.confirmPassword !== '' && values.newPassword !== values.confirmPassword
  const updatePassword = useMutation({
    mutationFn: () => request(UPDATE_PASSWORD, { data: values }),
    onSuccess: () => reset()
  })

  const submit = (event: FormEvent) => {
    event.preventDefault()
    updatePassword.mutate()
  }

  return (
    <form className="form" onSubmit={submit}>
      <Field label="Current password" type="password" autoComplete="current-password" required {...field('currentPassword')} />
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
      <ErrorMessage error={updatePassword.error} />
      {updatePassword.isSuccess && <SuccessMessage>Password changed. Your other devices are logged out.</SuccessMessage>}
      <Button type="submit" busy={updatePassword.isPending} busyLabel="Saving…" disabled={mismatch}>
        Change password
      </Button>
    </form>
  )
}

const DeleteAccount = () => {
  const [confirming, setConfirming] = useState(false)
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const deleteAccount = useMutation({
    mutationFn: async () => {
      await request(DELETE_ACCOUNT)
      // The account is gone, but its cookies are still in the browser. Should clearing them fail, they are no use to
      // anyone: the gateway refuses the tokens of an account that no longer exists.
      await request(LOGOUT).catch(() => undefined)
    },
    // Home first, so that leaving this private page does not send the user to log in
    onSuccess: async () => {
      // Committed at once (flushSync): the session must not end while this page is still on screen
      await navigate(ROUTES.HOME, { replace: true, flushSync: true })
      endSession(queryClient)
    }
  })

  if (!confirming) {
    return (
      <Button variant={BUTTON_VARIANTS.DANGER} onClick={() => setConfirming(true)}>
        Delete account
      </Button>
    )
  }

  return (
    <div className="confirm">
      <span>This can't be undone.</span>
      <Button variant={BUTTON_VARIANTS.DANGER} busy={deleteAccount.isPending} busyLabel="Deleting…" onClick={() => deleteAccount.mutate()}>
        Delete my account
      </Button>
      <Button variant={BUTTON_VARIANTS.QUIET} disabled={deleteAccount.isPending} onClick={() => setConfirming(false)}>
        Keep it
      </Button>
      <ErrorMessage error={deleteAccount.error} />
    </div>
  )
}

/** The signed-in user's profile, email, password, and the deletion of their account. */
export const AccountPage = () => {
  const { viewer } = useSession()

  useDocumentTitle('Your account')

  // RequireAuth renders this page only for a signed-in user
  if (!viewer) return null

  return (
    <section>
      <h1 className="page-title">Your account</h1>
      <AccountSection title="Profile" intro="Your name shows on your posts and comments.">
        <ProfileForm viewer={viewer} />
      </AccountSection>
      <AccountSection title="Email" intro="You log in with it, and receive mail about your account there.">
        <EmailForm viewer={viewer} />
      </AccountSection>
      <AccountSection title="Password">
        <PasswordForm />
      </AccountSection>
      <AccountSection title="Delete account" intro="Deletes your account. You can't log in with it again.">
        <DeleteAccount />
      </AccountSection>
    </section>
  )
}
