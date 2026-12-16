/** The proto package of the service, and its gRPC service and method. */
export const MAILER_PACKAGE = 'mailer'
export const MAILER_SERVICE = 'MailerService'
export const SEND_METHOD = 'send'

/**
 * The name the mailer's own spans are created under, the span of a mail being rendered and sent, and its template
 * (never the address or the data), named as in the other implementations of the blog.
 */
export const TRACER_NAME = 'mailer-svc'
export const SEND_SPAN = 'smtp send'
export const ATTR_MAIL_TEMPLATE = 'app.mail.template'
