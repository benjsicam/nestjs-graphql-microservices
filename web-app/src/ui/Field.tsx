import { useId, type InputHTMLAttributes, type ReactNode, type TextareaHTMLAttributes } from 'react'

interface FieldShellProps {
  label: string
  hint?: ReactNode
  children: (ids: { inputId: string; hintId?: string }) => ReactNode
}

const FieldShell = ({ label, hint, children }: FieldShellProps) => {
  const inputId = useId()
  const hintId = hint ? `${inputId}-hint` : undefined

  return (
    <div className="field">
      <label className="field__label" htmlFor={inputId}>
        {label}
      </label>
      {children({ inputId, hintId })}
      {hint && (
        <p className="field__hint" id={hintId}>
          {hint}
        </p>
      )}
    </div>
  )
}

interface FieldProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string
  hint?: ReactNode
}

export const Field = ({ label, hint, ...props }: FieldProps) => (
  <FieldShell label={label} hint={hint}>
    {({ inputId, hintId }) => <input {...props} id={inputId} aria-describedby={hintId} className="field__input" />}
  </FieldShell>
)

interface TextAreaFieldProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  label: string
  hint?: ReactNode
}

export const TextAreaField = ({ label, hint, ...props }: TextAreaFieldProps) => (
  <FieldShell label={label} hint={hint}>
    {({ inputId, hintId }) => <textarea {...props} id={inputId} aria-describedby={hintId} className="field__input field__input--multiline" />}
  </FieldShell>
)
