import { beforeEach, describe, expect, it, vi, type Mock } from 'vitest'

import { faker } from '@faker-js/faker'
import { PinoLogger } from 'nestjs-pino'
import { MailerService } from '@nestjs-modules/mailer'

import { MailerController } from './mailer.controller'

describe('MailerController', () => {
  let mailer: { sendMail: Mock }
  let controller: MailerController

  beforeEach(() => {
    mailer = { sendMail: vi.fn().mockResolvedValue({}) }

    const logger = { setContext: vi.fn(), info: vi.fn() } as unknown as PinoLogger

    controller = new MailerController(mailer as unknown as MailerService, logger)
  })

  it.each([
    ['signup', 'Welcome to GraphQL Blog'],
    ['new-comment', 'Notice: New Comment on your Post'],
    ['update-email', 'Notice: Email Update'],
    ['update-password', 'Notice: Password Update'],
    ['unknown', '']
  ])('sends the %s template with subject "%s"', async (template, subject) => {
    const to = faker.internet.email()
    const data = { name: faker.person.fullName() }

    const result = await controller.send({ template, to, data: Buffer.from(JSON.stringify(data)) })

    expect(result).toEqual({ isSent: true })
    expect(mailer.sendMail).toHaveBeenCalledWith({ to, subject, template, context: data })
  })
})
