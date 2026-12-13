/** The kinds of value a template's field takes. */
export type FieldType = 'text' | 'url' | 'minutes' | 'list'

export interface TemplateDefinition {
  subject: string
  /** Every field the template reads, all required. Nothing else reaches the template. */
  fields: Record<string, FieldType>
}

/**
 * The mails the service sends, by template name (a .pug file in ../templates). Only these can be sent: the name is
 * never used as a path otherwise.
 */
export const TEMPLATES: Record<string, TemplateDefinition> = {
  welcome: { subject: 'Welcome to GraphQL Blog', fields: { name: 'text' } },
  'password-changed': { subject: 'Your password was changed', fields: { name: 'text' } },
  'password-reset': { subject: 'Reset your password', fields: { name: 'text', resetUrl: 'url', expiresInMinutes: 'minutes' } },
  'email-changed': { subject: 'Your email address was changed', fields: { name: 'text' } },
  'email-changed-previous': { subject: 'Your email address was changed', fields: { name: 'text' } },
  'profile-updated': { subject: 'Your profile was updated', fields: { name: 'text', changes: 'list' } },
  'new-comment': { subject: 'New comment on your post', fields: { postAuthor: 'text', commentAuthor: 'text', comment: 'text', post: 'text' } }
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
export function templateContext(definition: TemplateDefinition, data: Record<string, unknown>): { context: Record<string, unknown> } | { invalid: string } {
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
