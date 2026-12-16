import { Controller } from '@nestjs/common'
import { GrpcMethod } from '@nestjs/microservices'
import { MailerService } from '@nestjs-modules/mailer'
import { SpanKind, SpanStatusCode, trace } from '@opentelemetry/api'
import { ATTR_ERROR_TYPE } from '@opentelemetry/semantic-conventions'

import { invalidArgument } from '../commons/rpc-errors'
import { ISendMailInput, ISendMailPayload } from './mailer.interface'
import { TEMPLATES, isSingleAddress, templateContext } from './templates'
import { ATTR_MAIL_TEMPLATE, MAILER_SERVICE, SEND_METHOD, SEND_SPAN, TRACER_NAME } from './mailer.constants'
import { ERROR_MESSAGES } from '../commons/error-messages'
import { addressRedactedError } from './redact'

@Controller()
export class MailerController {
  private readonly tracer = trace.getTracer(TRACER_NAME)

  constructor(private readonly service: MailerService) {}

  /**
   * Renders a template with its data (JSON) and sends it to one address. Neither the address nor the data is logged:
   * they are personal, and the data can hold a password reset link. Rendering and sending (the mailer renders the
   * template in sendMail) is a span of its own, with the template's name, which shows how long the SMTP server takes,
   * apart from the call.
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

    await this.tracer.startActiveSpan(SEND_SPAN, { kind: SpanKind.CLIENT, attributes: { [ATTR_MAIL_TEMPLATE]: template } }, async (span) => {
      try {
        await this.service.sendMail({ to, subject, template, text: TEMPLATES[template].text(result.context), context: { ...result.context, subject } })
      } catch (error) {
        // Recorded on the span, and logged, without the addresses the mail server quoted
        const redacted = addressRedactedError(error, to)
        const { code } = error as { code?: unknown }

        span.setAttribute(ATTR_ERROR_TYPE, typeof code === 'string' ? code : redacted.name)
        span.recordException(redacted)
        span.setStatus({ code: SpanStatusCode.ERROR })

        throw redacted
      } finally {
        span.end()
      }
    })

    return { isSent: true }
  }
}
