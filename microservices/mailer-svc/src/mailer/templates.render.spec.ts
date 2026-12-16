import { describe, expect, it, vi } from 'vitest'

import { MailerModule, MailerService } from '@nestjs-modules/mailer'
import { Test } from '@nestjs/testing'

import { mailOptions } from '../mail.options'
import { MailerController } from './mailer.controller'
import { TEMPLATES } from './templates'

const DATA: Record<string, Record<string, unknown>> = {
  welcome: { name: 'Ada <b>' },
  'password-changed': { name: 'Ada <b>' },
  'password-reset': { name: 'Ada <b>', resetUrl: 'https://blog.example/reset-password?token=abc&x="y"', expiresInMinutes: 30 },
  'email-changed': { name: 'Ada <b>' },
  'email-changed-previous': { name: 'Ada <b>' },
  'profile-updated': { name: 'Ada <b>', changes: ['name', 'age'] },
  'new-comment': { postAuthor: 'Ada <b>', commentAuthor: 'Bob', comment: '<script>alert(1)</script>', post: 'Hello' }
}

/** Renders every template for real, through the Pug adapter, into a JSON transport instead of an SMTP server. */
describe('templates', async () => {
  const moduleRef = await Test.createTestingModule({
    imports: [MailerModule.forRoot({ ...mailOptions({}), transport: { jsonTransport: true } })],
    controllers: [MailerController]
  }).compile()

  const mailer = moduleRef.get(MailerService)
  const controller = moduleRef.get(MailerController)

  const sendMail = vi.spyOn(mailer, 'sendMail')

  const render = async (template: string, data = DATA[template]): Promise<{ subject: string; html: string; text: string; to: { address: string; name: string }[] }> => {
    sendMail.mockClear()

    await controller.send({ template, to: 'ada@example.com', data: Buffer.from(JSON.stringify(data)) })

    // The JSON transport hands back the message it would have sent
    return JSON.parse((await sendMail.mock.results[0].value).message)
  }

  it('has test data for every template', () => {
    expect(Object.keys(DATA).sort()).toEqual(Object.keys(TEMPLATES).sort())
  })

  it.each(Object.keys(TEMPLATES))('renders %s with its subject, escaping what users typed', async (template) => {
    const mail = await render(template)

    expect(mail.subject).toBe(TEMPLATES[template].subject)
    expect(mail.to).toEqual([{ address: 'ada@example.com', name: '' }])
    expect(mail.html).toContain(`<title>${TEMPLATES[template].subject}</title>`)
    expect(mail.html).toContain('Ada &lt;b&gt;')
    expect(mail.html).not.toContain('<b>')
    expect(mail.html).not.toContain('<script>')
  })

  it.each(Object.keys(TEMPLATES))('sends %s with a plain text alternative, as the user typed it', async (template) => {
    const mail = await render(template)

    expect(mail.text).toMatch(/^Hi Ada <b>,\n\n/)
    expect(mail.text).not.toMatch(/<p>|&lt;|#\{|\$\{|undefined/)
  })

  it('puts the reset link and the comment in the plain text', async () => {
    expect((await render('password-reset')).text).toContain('\n\nhttps://blog.example/reset-password?token=abc&x="y"\n\nThe link works once, for 30 minutes.')
    expect((await render('profile-updated')).text).toContain('Changed: name, age.')
    expect((await render('new-comment')).text).toBe('Hi Ada <b>,\n\nBob commented on your post "Hello":\n\n> <script>alert(1)</script>\n')
  })

  it('quotes every line of a comment, and keeps names and titles on their line, in the plain text', async () => {
    const { text } = await render('new-comment', { postAuthor: 'Ada\n\nLovelace', commentAuthor: 'Bob', comment: 'First line\r\n\nThird line', post: 'Hello\nWorld' })

    expect(text).toBe('Hi Ada Lovelace,\n\nBob commented on your post "Hello World":\n\n> First line\n>\n> Third line\n')
  })

  it('links to the password reset page, for the given time', async () => {
    const { html } = await render('password-reset')

    expect(html).toContain('href="https://blog.example/reset-password?token=abc&amp;x=&quot;y&quot;"')
    expect(html).toContain('for 30 minutes')
  })

  it('lists what changed in the profile', async () => {
    expect((await render('profile-updated')).html).toContain('Changed: name, age.')
  })
})
