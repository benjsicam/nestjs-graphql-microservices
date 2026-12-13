import { Controller } from '@nestjs/common'
import { GrpcMethod } from '@nestjs/microservices'
import { MailerService } from '@nestjs-modules/mailer'

import { invalidArgument } from '../commons/rpc-errors'
import { ISendMailInput, ISendMailPayload } from './mailer.interface'
import { TEMPLATES, isSingleAddress, templateContext } from './templates'
import { MAILER_SERVICE, SEND_METHOD } from './mailer.constants'
import { ERROR_MESSAGES } from '../commons/error-messages'

@Controller()
export class MailerController {
  constructor(private readonly service: MailerService) {}

  /**
   * Renders a template with its data (JSON) and sends it to one address. Neither the address nor the data is logged:
   * they are personal, and the data can hold a password reset link.
   */
  @GrpcMethod(MAILER_SERVICE, SEND_METHOD)
  async send({ template, to, data }: ISendMailInput): Promise<ISendMailPayload> {
    if (!Object.hasOwn(TEMPLATES, template)) throw invalidArgument(ERROR_MESSAGES.UNKNOWN_TEMPLATE)

    if (!isSingleAddress(to)) throw invalidArgument(ERROR_MESSAGES.INVALID_RECIPIENT)

    let parsed: unknown

    try {
      parsed = JSON.parse(Buffer.from(data ?? []).toString())
    } catch {
      throw invalidArgument(ERROR_MESSAGES.DATA_NOT_JSON)
    }

    if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) throw invalidArgument(ERROR_MESSAGES.DATA_NOT_OBJECT)

    const { subject } = TEMPLATES[template]
    const result = templateContext(TEMPLATES[template], parsed as Record<string, unknown>)

    if ('invalid' in result) throw invalidArgument(ERROR_MESSAGES.INVALID_FIELD(result.invalid))

    await this.service.sendMail({ to, subject, template, context: { ...result.context, subject } })

    return { isSent: true }
  }
}
