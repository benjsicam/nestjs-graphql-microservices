import { Controller } from '@nestjs/common'
import { GrpcMethod } from '@nestjs/microservices'
import { MailerService } from '@nestjs-modules/mailer'

import { invalidArgument } from '../commons/rpc-errors'
import { ISendMailInput, ISendMailPayload } from './mailer.interface'
import { TEMPLATES, isSingleAddress, templateContext } from './templates'

@Controller()
export class MailerController {
  constructor(private readonly service: MailerService) {}

  /**
   * Renders a template with its data (JSON) and sends it to one address. Neither the address nor the data is logged:
   * they are personal, and the data can hold a password reset link.
   */
  @GrpcMethod('MailerService', 'send')
  async send({ template, to, data }: ISendMailInput): Promise<ISendMailPayload> {
    if (!Object.hasOwn(TEMPLATES, template)) throw invalidArgument('Unknown template.')

    if (!isSingleAddress(to)) throw invalidArgument('The recipient must be one email address.')

    let parsed: unknown

    try {
      parsed = JSON.parse(Buffer.from(data ?? []).toString())
    } catch {
      throw invalidArgument('The template data is not JSON.')
    }

    if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) throw invalidArgument('The template data must be a JSON object.')

    const { subject } = TEMPLATES[template]
    const result = templateContext(TEMPLATES[template], parsed as Record<string, unknown>)

    if ('invalid' in result) throw invalidArgument(`The template data has no valid ${result.invalid}.`)

    await this.service.sendMail({ to, subject, template, context: { ...result.context, subject } })

    return { isSent: true }
  }
}
