import { join } from 'path'

import { describe, expect, it } from 'vitest'

import { PugAdapter } from '@nestjs-modules/mailer/dist/adapters/pug.adapter'

import { DEFAULT_FROM, mailOptions } from './mail.options'

describe('mailOptions', () => {
  it('logs in to the SMTP server with SMTP_USER and SMTP_PASS, over TLS when SMTP_SECURE=true', () => {
    const options = mailOptions({ SMTP_HOST: 'smtp.example.com', SMTP_PORT: '2465', SMTP_SECURE: 'true', SMTP_USER: 'user', SMTP_PASS: 'pass', MAIL_FROM: 'Blog <blog@example.com>' })

    expect(options.transport).toEqual({ host: 'smtp.example.com', port: 2465, secure: true, auth: { user: 'user', pass: 'pass' } })
    expect(options.defaults).toEqual({ from: 'Blog <blog@example.com>' })
  })

  it('takes the port as a number, 465 by default with TLS', () => {
    expect(mailOptions({ SMTP_SECURE: 'true' }).transport).toMatchObject({ port: 465, secure: true })
  })

  it('defaults to port 587 (STARTTLS), no login and the default sender', () => {
    const options = mailOptions({ SMTP_HOST: 'mailpit', SMTP_PORT: '' })

    expect(options.transport).toEqual({ host: 'mailpit', port: 587, secure: false })
    expect(options.defaults).toEqual({ from: DEFAULT_FROM })
  })

  it.each(['465x', 'smtp', '0', '70000', '25.5'])('refuses SMTP_PORT=%s', (SMTP_PORT) => {
    expect(() => mailOptions({ SMTP_PORT })).toThrow(`SMTP_PORT must be a port number, not "${SMTP_PORT}"`)
  })

  it('renders the templates next to it with Pug, cached in production only', () => {
    expect(mailOptions({ NODE_ENV: 'production' }).template).toEqual({ dir: join(__dirname, 'templates'), adapter: expect.any(PugAdapter), options: { cache: true } })
    expect(mailOptions({}).template.options).toEqual({ cache: false })
  })
})
