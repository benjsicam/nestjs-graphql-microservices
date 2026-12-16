/**
 * What looks like an email address in a message: a local part (quoted, or with any character an address may have
 * unquoted, apostrophes included), then a domain. The same pattern as the Go mailers'.
 */
const EMAIL_ADDRESS = /(?:"[^"\r\n]*"|[^\s<>"@,;:()[\]]+)@[^\s<>"'@,;:()[\]]+/g

/** A text with neither the recipient, however it is written, nor anything else that looks like an email address. */
export const redactAddresses = (text: string, to: string): string => (to ? text.split(to).join('[address]') : text).replace(EMAIL_ADDRESS, '[address]')

/**
 * An error of sending a mail without the email addresses in it: SMTP servers quote the recipient in their replies
 * ("550 5.1.1 <jane@example.com>: Recipient address rejected"), nodemailer adds the replies and the rejected addresses
 * to its errors, and the error reaches the logs and the traces. The message, the stack and the other text properties
 * (such as the SMTP response) are redacted; numbers and flags (such as the response code) stay, and lists and objects
 * (such as the rejected addresses) are left out.
 */
export const addressRedactedError = (error: unknown, to: string): Error => {
  const source = error instanceof Error ? error : new Error(String(error))
  const redacted = new Error(redactAddresses(source.message, to))

  redacted.name = source.name
  redacted.stack = source.stack === undefined ? undefined : redactAddresses(source.stack, to)

  for (const [key, value] of Object.entries(source)) {
    if (typeof value === 'string') Object.assign(redacted, { [key]: redactAddresses(value, to) })
    else if (typeof value === 'number' || typeof value === 'boolean') Object.assign(redacted, { [key]: value })
  }

  return redacted
}
