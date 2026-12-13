import { Controller } from '@nestjs/common'
import { GrpcMethod } from '@nestjs/microservices'
import { MailerService } from '@nestjs-modules/mailer'

import { invalidArgument } from '../commons/rpc-errors'
import { ISendMailInput, ISendMailPayload } from './mailer.interface'

/** The subject of each template */
const SUBJECTS: Record<string, string> = {
  'new-comment': 'Notice: New Comment on your Post',
  signup: 'Welcome to GraphQL Blog',
  'update-email': 'Notice: Email Update',
  'update-password': 'Notice: Password Update'
}

@Controller()
export class MailerController {
  constructor(private readonly service: MailerService) {}

  @GrpcMethod('MailerService', 'send')
  async send({ template, to, data }: ISendMailInput): Promise<ISendMailPayload> {
    if (!Object.hasOwn(SUBJECTS, template)) throw invalidArgument('Unknown template.')

    let context: Record<string, unknown>

    try {
      context = JSON.parse(Buffer.from(data).toString())
    } catch {
      throw invalidArgument('The template data is not JSON.')
    }

    await this.service.sendMail({ to, subject: SUBJECTS[template], template, context })

    return { isSent: true }
  }
}
