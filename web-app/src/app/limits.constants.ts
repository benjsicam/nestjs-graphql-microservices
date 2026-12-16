/**
 * The limits of the fields the gateway accepts: the same in every implementation of this API. The browser checks them
 * first, so that a form says what is wrong before it is sent.
 */
export const NAME_MAX_LENGTH = 100
export const EMAIL_MAX_LENGTH = 254
/** bcrypt reads 72 bytes at most: the gateway refuses a longer password (in bytes), rather than cutting it short. */
export const PASSWORD_MAX_LENGTH = 72
export const AGE_MAX = 150
export const TITLE_MAX_LENGTH = 200
export const BODY_MAX_LENGTH = 20000
export const COMMENT_MAX_LENGTH = 2000
