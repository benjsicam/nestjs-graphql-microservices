/** The kinds of value a template's field takes. */
export type FieldType = 'text' | 'url' | 'minutes' | 'list'

export interface TemplateDefinition {
  subject: string
  /** Every field the template reads, all required. Nothing else reaches the template. */
  fields: Record<string, FieldType>
  /**
   * The plain text alternative of the HTML (the .pug file), from a context checked against `fields`: for mail clients
   * that show no HTML, and for spam filters, which distrust HTML-only mail.
   */
  text: (context: Record<string, unknown>) => string
}

/**
 * A value of a checked context as one line of text, a list joined with commas: a line break in a name or a title would
 * otherwise start a paragraph of its own, which would read as the mail's own words.
 */
const show = (value: unknown): string => (Array.isArray(value) ? value.join(', ') : String(value)).replace(/\s*[\r\n]+\s*/g, ' ')

/** Text quoted on every line, as mail clients quote, so that no line of it reads as the mail's own words. */
const quote = (value: unknown): string =>
  String(value)
    .split(/\r\n|\r|\n/)
    .map((line) => (line ? `> ${line}` : '>'))
    .join('\n')

/** Paragraphs of plain text, separated by a blank line. */
const paragraphs = (...lines: string[]): string => `${lines.join('\n\n')}\n`

/**
 * The mails the service sends, by template name (a .pug file in ../templates). Only these can be sent: the name is
 * never used as a path otherwise.
 */
export const TEMPLATES: Record<string, TemplateDefinition> = {
  welcome: { subject: 'Welcome to GraphQL Blog', fields: { name: 'text' }, text: (c) => paragraphs(`Hi ${show(c.name)},`, 'Welcome to GraphQL Blog! Your account is ready: you can log in with this email address and start writing posts.') },
  'password-changed': {
    subject: 'Your password was changed',
    fields: { name: 'text' },
    text: (c) => paragraphs(`Hi ${show(c.name)},`, 'The password of your GraphQL Blog account was just changed, and every device that was logged in has been logged out.', 'If you did not make this change, reset your password now from the login page, as someone else may know it.')
  },
  'password-reset': {
    subject: 'Reset your password',
    fields: { name: 'text', resetUrl: 'url', expiresInMinutes: 'minutes' },
    text: (c) =>
      paragraphs(
        `Hi ${show(c.name)},`,
        'Someone asked to reset the password of your GraphQL Blog account. If it was you, choose a new password here:',
        show(c.resetUrl),
        `The link works once, for ${show(c.expiresInMinutes)} minutes. If you did not ask for it, ignore this email: your password stays as it is.`
      )
  },
  'email-changed': { subject: 'Your email address was changed', fields: { name: 'text' }, text: (c) => paragraphs(`Hi ${show(c.name)},`, 'This address is now the email of your GraphQL Blog account: use it to log in from now on. Every device that was logged in has been logged out.') },
  'email-changed-previous': {
    subject: 'Your email address was changed',
    fields: { name: 'text' },
    text: (c) =>
      paragraphs(
        `Hi ${show(c.name)},`,
        'The email of your GraphQL Blog account was just changed, so this address is no longer linked to it, and every device that was logged in has been logged out.',
        'If you did not make this change, contact us right away: someone else may have access to your account.'
      )
  },
  'profile-updated': {
    subject: 'Your profile was updated',
    fields: { name: 'text', changes: 'list' },
    text: (c) => paragraphs(`Hi ${show(c.name)},`, `Your GraphQL Blog profile was updated. Changed: ${show(c.changes)}.`, 'If you did not make this change, change your password, as someone else may have access to your account.')
  },
  'new-comment': { subject: 'New comment on your post', fields: { postAuthor: 'text', commentAuthor: 'text', comment: 'text', post: 'text' }, text: (c) => paragraphs(`Hi ${show(c.postAuthor)},`, `${show(c.commentAuthor)} commented on your post "${show(c.post)}":`, quote(c.comment)) }
}

const isText = (value: unknown): value is string => typeof value === 'string' && value.trim().length > 0

const isUrl = (value: unknown): boolean => {
  if (!isText(value)) return false

  try {
    // Only links to web pages: a javascript: or data: URL in an email is an attack
    return ['https:', 'http:'].includes(new URL(value).protocol)
  } catch {
    return false
  }
}

const VALID: Record<FieldType, (value: unknown) => boolean> = {
  text: isText,
  url: isUrl,
  minutes: (value) => Number.isInteger(value) && (value as number) > 0,
  list: (value) => Array.isArray(value) && value.length > 0 && value.every(isText)
}

/**
 * The context of a template: its fields, taken from the data, or the name of the first one missing or invalid.
 * Fields the template does not declare are dropped, since the Pug adapter merges the context into Pug's own options
 * (a `basedir`, `filename` or `filters` field would change how the template is rendered).
 */
export function templateContext(definition: Pick<TemplateDefinition, 'fields'>, data: Record<string, unknown>): { context: Record<string, unknown> } | { invalid: string } {
  const context: Record<string, unknown> = {}

  for (const [field, type] of Object.entries(definition.fields)) {
    if (!VALID[type](data[field])) return { invalid: field }

    context[field] = data[field]
  }

  return { context }
}

/**
 * Whether a recipient is one plain address. A list (commas, semicolons), a display name or a line break would let the
 * caller send the mail to more people, or add headers.
 */
export const isSingleAddress = (to: unknown): boolean => typeof to === 'string' && to.length <= 254 && /^[^\s@,;:<>()[\]\\"]+@[^\s@,;:<>()[\]\\"]+\.[^\s@,;:<>()[\]\\"]+$/.test(to)
