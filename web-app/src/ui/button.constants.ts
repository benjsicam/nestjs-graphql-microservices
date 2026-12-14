/** The looks of a button: the main action, a secondary one, and one that destroys something. */
export const BUTTON_VARIANTS = {
  PRIMARY: 'primary',
  QUIET: 'quiet',
  DANGER: 'danger'
} as const

export type ButtonVariant = (typeof BUTTON_VARIANTS)[keyof typeof BUTTON_VARIANTS]
