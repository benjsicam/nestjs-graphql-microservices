import { beforeEach, describe, expect, it, vi, type Mock } from 'vitest'

import { faker } from '@faker-js/faker'
import { MailerService } from '@nestjs-modules/mailer'

import { SpanKind, SpanStatusCode } from '@opentelemetry/api'

import { invalidArgument } from '../commons/rpc-errors'
import { inMemoryTracing } from '../testing/tracing'
import { MailerController } from './mailer.controller'

const json = (value: unknown): Buffer => Buffer.from(JSON.stringify(value))

describe('MailerController', () => {
  const { spans, reset } = inMemoryTracing({ global: true })
  let mailer: { sendMail: Mock }
  let controller: MailerController

  beforeEach(() => {
    reset()
    mailer = { sendMail: vi.fn().mockResolvedValue({}) }

    controller = new MailerController(mailer as unknown as MailerService)
  })

  it.each([
    ['welcome', 'Welcome to GraphQL Blog', { name: 'Ada' }],
    ['password-changed', 'Your password was changed', { name: 'Ada' }],
    ['password-reset', 'Reset your password', { name: 'Ada', resetUrl: 'https://blog.example/reset?token=abc', expiresInMinutes: 30 }],
    ['email-changed', 'Your email address was changed', { name: 'Ada' }],
    ['email-changed-previous', 'Your email address was changed', { name: 'Ada' }],
    ['profile-updated', 'Your profile was updated', { name: 'Ada', changes: ['name', 'age'] }],
    ['new-comment', 'New comment on your post', { postAuthor: 'Ada', commentAuthor: 'Bob', comment: 'Nice', post: 'Hello' }]
  ])('sends the %s template with subject "%s", the data as its context', async (template, subject, data) => {
    const to = faker.internet.email()

    const result = await controller.send({ template, to, data: json(data) })

    expect(result).toEqual({ isSent: true })
    expect(mailer.sendMail).toHaveBeenCalledWith({ to, subject, template, text: expect.stringMatching(/^Hi /), context: { ...data, subject } })
  })

  it('keeps only the fields the template reads, so that none can act as a Pug option', async () => {
    await controller.send({ template: 'welcome', to: 'ada@example.com', data: json({ name: 'Ada', basedir: '/', filename: '/etc/passwd', filters: {} }) })

    expect(mailer.sendMail.mock.calls[0][0].context).toEqual({ name: 'Ada', subject: 'Welcome to GraphQL Blog' })
  })

  it.each(['unknown', 'constructor', '../welcome', 'layouts/main', 'signup'])('refuses the unknown template %s', async (template) => {
    await expect(controller.send({ template, to: faker.internet.email(), data: json({ name: 'Ada' }) })).rejects.toEqual(invalidArgument('Unknown template.'))
    expect(mailer.sendMail).not.toHaveBeenCalled()
  })

  it.each(['', 'ada', 'ada@example.com, eve@example.com', 'ada@example.com;eve@example.com', 'Ada <ada@example.com>', 'ada@example.com\nBcc: eve@example.com', undefined])('refuses the recipient %j', async (to) => {
    await expect(controller.send({ template: 'welcome', to, data: json({ name: 'Ada' }) })).rejects.toEqual(invalidArgument('The recipient must be one email address.'))
    expect(mailer.sendMail).not.toHaveBeenCalled()
  })

  it.each([Buffer.from('{'), undefined])('refuses template data that is not JSON (%j)', async (data) => {
    await expect(controller.send({ template: 'welcome', to: faker.internet.email(), data })).rejects.toEqual(invalidArgument('The template data is not JSON.'))
    expect(mailer.sendMail).not.toHaveBeenCalled()
  })

  it.each(['null', '[]', '"Ada"'])('refuses template data that is not an object (%s)', async (data) => {
    await expect(controller.send({ template: 'welcome', to: faker.internet.email(), data: Buffer.from(data) })).rejects.toEqual(invalidArgument('The template data must be a JSON object.'))
  })

  it('names the first field missing from the data', async () => {
    await expect(controller.send({ template: 'password-reset', to: faker.internet.email(), data: json({ name: 'Ada', expiresInMinutes: 30 }) })).rejects.toEqual(invalidArgument('The template data has no valid resetUrl.'))
    expect(mailer.sendMail).not.toHaveBeenCalled()
  })

  it('lets a failure of the mail server through, to be logged and answered as INTERNAL', async () => {
    mailer.sendMail.mockRejectedValue(Object.assign(new Error('connect ECONNREFUSED'), { code: 'ESOCKET' }))

    await expect(controller.send({ template: 'welcome', to: faker.internet.email(), data: json({ name: 'Ada' }) })).rejects.toMatchObject({ message: 'connect ECONNREFUSED', code: 'ESOCKET' })
  })

  it('renders and sends in a span of its own, named after the template only', async () => {
    await controller.send({ template: 'welcome', to: 'ada@example.com', data: json({ name: 'Ada' }) })

    const [span] = spans()

    expect(span).toMatchObject({ name: 'smtp send', kind: SpanKind.CLIENT, attributes: { 'app.mail.template': 'welcome' } })
    expect(JSON.stringify(span.attributes)).not.toContain('ada@example.com')
  })

  it('marks the span of a mail the SMTP server refused, with the failure but without the addresses it quotes', async () => {
    mailer.sendMail.mockRejectedValue(Object.assign(new Error('550 <ada@example.com>: Mailbox unavailable'), { code: 'EENVELOPE' }))

    await expect(controller.send({ template: 'welcome', to: 'ada@example.com', data: json({ name: 'Ada' }) })).rejects.toThrow('550 <[address]>: Mailbox unavailable')

    const [span] = spans()

    expect(span.status).toEqual({ code: SpanStatusCode.ERROR })
    expect(span.attributes['error.type']).toBe('EENVELOPE')
    expect(span.events[0].attributes).toMatchObject({ 'exception.message': '550 <[address]>: Mailbox unavailable' })
    expect(JSON.stringify({ status: span.status, attributes: span.attributes, events: span.events })).not.toContain('@')
  })

  it('keeps the addresses a mail server quotes out of the failure it logs', async () => {
    const reply = '550 5.1.1 <jane.doe+blog@example.com>: Recipient address rejected; also bob@mail.example.org'
    const refused = Object.assign(new Error(`Can't send mail - all recipients were rejected: ${reply}`), {
      code: 'EENVELOPE',
      response: reply,
      responseCode: 550,
      command: 'RCPT TO',
      rejected: ['jane.doe+blog@example.com'],
      rejectedErrors: [new Error(reply)]
    })

    mailer.sendMail.mockRejectedValue(refused)

    const error = await controller.send({ template: 'welcome', to: 'jane.doe+blog@example.com', data: json({ name: 'Ada' }) }).catch((failure: unknown) => failure)

    expect(error).toMatchObject({
      message: "Can't send mail - all recipients were rejected: 550 5.1.1 <[address]>: Recipient address rejected; also [address]",
      code: 'EENVELOPE',
      responseCode: 550,
      command: 'RCPT TO'
    })
    expect(JSON.stringify({ ...(error as object), stack: (error as Error).stack })).not.toContain('@')
  })

  it.each([
    [new TypeError('boom'), 'TypeError'],
    [{}, 'Error']
  ])('names the failure of %p by its type when it has no code', async (error, type) => {
    mailer.sendMail.mockRejectedValue(error)

    await expect(controller.send({ template: 'welcome', to: 'ada@example.com', data: json({ name: 'Ada' }) })).rejects.toMatchObject({ name: type })

    expect(spans()[0].attributes['error.type']).toBe(type)
  })
})
