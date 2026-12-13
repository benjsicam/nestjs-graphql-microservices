import type { ButtonHTMLAttributes } from 'react'

import { BUTTON_VARIANTS, type ButtonVariant } from './button.constants'

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant
  /** While the action runs: the button is disabled and says what it is doing */
  busy?: boolean
  busyLabel?: string
}

export const Button = ({ variant = BUTTON_VARIANTS.PRIMARY, busy = false, busyLabel, disabled, children, className, type = 'button', ...props }: ButtonProps) => (
  <button {...props} type={type} className={['button', `button--${variant}`, className].filter(Boolean).join(' ')} disabled={disabled || busy} aria-busy={busy || undefined}>
    {busy && busyLabel ? busyLabel : children}
  </button>
)
