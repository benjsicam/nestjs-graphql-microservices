/** The proto package of the service, and its gRPC service and method. */
export const MAILER_PACKAGE = 'mailer'
export const MAILER_SERVICE = 'MailerService'
export const SEND_METHOD = 'send'

/** The name the mailer's own spans are created under, the span of a mail being rendered and sent, and its template. */
export const TRACER_NAME = 'mailer-svc'
export const SEND_SPAN = 'mail send'
export const ATTR_MAIL_TEMPLATE = 'mail.template'
