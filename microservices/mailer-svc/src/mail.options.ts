import { join } from 'path'

import { MailerOptions } from '@nestjs-modules/mailer'
import { PugAdapter } from '@nestjs-modules/mailer/dist/adapters/pug.adapter'
import { NODE_ENVS } from './commons/env.constants'

export type Env = Record<string, string | undefined>

/** The sender of every mail, unless MAIL_FROM says otherwise. */
export const DEFAULT_FROM = '"GraphQL Blog" <no-reply@localhost>'

/**
 * The SMTP connection and templates. SMTP_SECURE=true is TLS from the start (port 465 by default); otherwise the
 * connection is upgraded with STARTTLS when the server offers it (port 587 by default). Without SMTP_USER, no login
 * is attempted, as with a local relay or Mailpit.
 */
export const mailOptions = (env: Env): MailerOptions => {
  const secure = env.SMTP_SECURE === 'true'
  const port = env.SMTP_PORT ? Number(env.SMTP_PORT) : secure ? 465 : 587

  // A typo must stop the service at startup, rather than send to another port than the one configured
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error(`SMTP_PORT must be a port number, not "${env.SMTP_PORT}"`)

  return {
    transport: {
      host: env.SMTP_HOST,
      port,
      secure,
      ...(env.SMTP_USER ? { auth: { user: env.SMTP_USER, pass: env.SMTP_PASS } } : {})
    },
    defaults: {
      from: env.MAIL_FROM || DEFAULT_FROM
    },
    template: {
      dir: join(__dirname, 'templates'),
      adapter: new PugAdapter(),
      // Compiled once per template in production, read again each time elsewhere so that edits show up
      options: { cache: env.NODE_ENV === NODE_ENVS.PRODUCTION }
    }
  }
}
