import { beforeEach, describe, expect, it, vi, type Mock } from 'vitest'

import { faker } from '@faker-js/faker'
import { MailerService } from '@nestjs-modules/mailer'

import { invalidArgument } from '../commons/rpc-errors'
import { MailerController } from './mailer.controller'

describe('MailerController', () => {
  let mailer: { sendMail: Mock }
  let controller: MailerController

  beforeEach(() => {
    mailer = { sendMail: vi.fn().mockResolvedValue({}) }

    controller = new MailerController(mailer as unknown as MailerService)
  })

  it.each([
    ['signup', 'Welcome to GraphQL Blog'],
    ['new-comment', 'Notice: New Comment on your Post'],
    ['update-email', 'Notice: Email Update'],
    ['update-password', 'Notice: Password Update']
  ])('sends the %s template with subject "%s"', async (template, subject) => {
    const to = faker.internet.email()
    const data = { name: faker.person.fullName() }

    const result = await controller.send({ template, to, data: Buffer.from(JSON.stringify(data)) })

    expect(result).toEqual({ isSent: true })
    expect(mailer.sendMail).toHaveBeenCalledWith({ to, subject, template, context: data })
  })

  it.each(['unknown', 'constructor', '../signup'])('refuses the unknown template %s', async (template) => {
    await expect(controller.send({ template, to: faker.internet.email(), data: Buffer.from('{}') })).rejects.toEqual(invalidArgument('Unknown template.'))
    expect(mailer.sendMail).not.toHaveBeenCalled()
  })

  it('refuses template data that is not JSON', async () => {
    await expect(controller.send({ template: 'signup', to: faker.internet.email(), data: Buffer.from('{') })).rejects.toEqual(invalidArgument('The template data is not JSON.'))
    expect(mailer.sendMail).not.toHaveBeenCalled()
  })

  it('lets a failure of the mail server through, to be logged and answered as INTERNAL', async () => {
    const error = new Error('connect ECONNREFUSED')

    mailer.sendMail.mockRejectedValue(error)

    await expect(controller.send({ template: 'signup', to: faker.internet.email(), data: Buffer.from('{}') })).rejects.toBe(error)
  })
})
