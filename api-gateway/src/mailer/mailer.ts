import { Inject, Injectable, OnModuleInit } from '@nestjs/common'
import { ClientGrpcProxy } from '@nestjs/microservices'
import { PinoLogger } from 'nestjs-pino'
import { lastValueFrom } from 'rxjs'

import { IMailerService } from './mailer.interface'
import { MAILER_SERVICE_CLIENT, MAILER_SERVICE } from './mailer.constants'

/** The mails the gateway sends, with the data each template reads (see mailer-svc's templates). */
export interface MailTemplates {
  welcome: { name: string }
  'password-changed': { name: string }
  'password-reset': { name: string; resetUrl: string; expiresInMinutes: number }
  'email-changed': { name: string }
  'email-changed-previous': { name: string }
  'profile-updated': { name: string; changes: string[] }
}

/**
 * Sends mails through mailer-svc, without holding up or failing what the user did: a mail that cannot be sent (the
 * mailer or the SMTP server is down, slow or refuses it) is logged, and the user's action stands.
 */
@Injectable()
export class Mailer implements OnModuleInit {
  private service: IMailerService

  constructor(
    @Inject(MAILER_SERVICE_CLIENT) private readonly client: ClientGrpcProxy,
    private readonly logger: PinoLogger
  ) {
    logger.setContext(Mailer.name)
  }

  onModuleInit(): void {
    this.service = this.client.getService<IMailerService>(MAILER_SERVICE)
  }

  /**
   * Starts sending a mail and returns at once. The promise it returns, which callers need not wait for, settles once
   * the mail is sent or the failure logged; it never rejects. Neither the address nor the data is logged: they are
   * personal, and a password reset link in the data would let anyone reading the logs take over the account.
   */
  send<T extends keyof MailTemplates>(template: T, to: string, data: MailTemplates[T]): Promise<void> {
    // Called within the request, so the call to mailer-svc carries the request's id (see grpc/client-options.ts)
    return Promise.resolve()
      .then(() => lastValueFrom(this.service.send({ template, to, data: Buffer.from(JSON.stringify(data)) })))
      .then(
        () => this.logger.info({ template }, 'Mail sent'),
        (error: { code?: number; details?: string; message?: string }) => this.logger.error({ template, err: { code: error?.code, message: error?.details || error?.message } }, 'Mail not sent')
      )
  }
}
