import { userInputError } from './errors'

/**
 * The limits of the fields a client writes. They are the same in every implementation of this API (see CLAUDE.md),
 * and are checked here, at the edge, before any service is called.
 */
export const LIMITS = {
  /** A user's name, in characters */
  NAME_MAX_LENGTH: 100,
  /** An email, in characters: the longest address SMTP delivers */
  EMAIL_MAX_LENGTH: 254,
  AGE_MAX: 150,
  /** A post's title, in characters */
  TITLE_MAX_LENGTH: 200,
  /** A post's body, in characters */
  BODY_MAX_LENGTH: 20000,
  /** A comment, in characters */
  COMMENT_MAX_LENGTH: 2000
} as const

/** bcrypt reads 72 bytes at most: a longer password is refused, rather than cut short silently. */
export const MAX_PASSWORD_BYTES = 72

/** Refuses a text field (when it is given) that is shorter than min or longer than max characters (code points). */
export const checkLength = (field: string, value: string | null | undefined, max: number, min = 0): void => {
  if (value === undefined || value === null) return

  const length = [...value].length

  if (length < min || length > max) throw userInputError(min > 0 ? `${field} must be ${min} to ${max} characters.` : `${field} must be at most ${max} characters.`)
}

/** Refuses an age (when it is given) over AGE_MAX; the UnsignedInt scalar already refuses a negative one. */
export const checkAge = (age: number | null | undefined): void => {
  if (age !== undefined && age !== null && age > LIMITS.AGE_MAX) throw userInputError(`age must be at most ${LIMITS.AGE_MAX}.`)
}
