/**
 * The limits of the fields the gateway accepts: the same in every implementation of this API. The browser checks them
 * first, so that a form says what is wrong before it is sent.
 *
 * Passwords have no maxLength: a browser cuts a pasted value short without a word, so the account would get a password
 * other than the one the user has, and the limit is 72 bytes, not characters (bcrypt reads no more). The gateway
 * refuses a longer one, and the form shows its message.
 */
export const NAME_MAX_LENGTH = 100
export const EMAIL_MAX_LENGTH = 254
export const AGE_MAX = 150
export const TITLE_MAX_LENGTH = 200
export const BODY_MAX_LENGTH = 20000
export const COMMENT_MAX_LENGTH = 2000
