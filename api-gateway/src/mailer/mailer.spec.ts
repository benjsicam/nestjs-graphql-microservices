import { beforeEach, describe, expect, it, vi, type Mock } from 'vitest'

import { ClientGrpcProxy } from '@nestjs/microservices'
import { PinoLogger } from 'nestjs-pino'
import { of, throwError } from 'rxjs'

import { Mailer } from './mailer'

describe('Mailer', () => {
  let send: Mock
  let logger: { setContext: Mock; info: Mock; error: Mock }
  let mailer: Mailer

  const RESET = { name: 'Ada', resetUrl: 'https://app.example.com/reset-password?token=secret-token', expiresInMinutes: 30 }

  beforeEach(() => {
    send = vi.fn(() => of({ isSent: true }))
    logger = { setContext: vi.fn(), info: vi.fn(), error: vi.fn() }
    mailer = new Mailer({ getService: () => ({ send }) } as unknown as ClientGrpcProxy, logger as unknown as PinoLogger)
    mailer.onModuleInit()
  })

  it('sends the template, the address and the data as JSON to mailer-svc, and logs only the template', async () => {
    await mailer.send('password-reset', 'ada@example.com', RESET)

    expect(logger.setContext).toHaveBeenCalledWith('Mailer')
    expect(send).toHaveBeenCalledWith({ template: 'password-reset', to: 'ada@example.com', data: Buffer.from(JSON.stringify(RESET)) })
    expect(logger.info).toHaveBeenCalledWith({ template: 'password-reset' }, 'Mail sent')
  })

  it('returns before the mail is sent', () => {
    void mailer.send('welcome', 'ada@example.com', { name: 'Ada' })

    expect(send).not.toHaveBeenCalled()
  })

  it.each([
    [
      'a gRPC error, with its status and the service’s message',
      Object.assign(new Error('14 UNAVAILABLE: No connection established'), { code: 14, details: 'No connection established' }),
      { code: 14, message: 'No connection established' }
    ],
    ['any other error, with its message', new Error('boom'), { code: undefined, message: 'boom' }],
    ['a thrown value that is not an error', undefined, { code: undefined, message: undefined }]
  ])('logs %s, without the address or the data, and does not reject', async (_, error, logged) => {
    send.mockReturnValue(throwError(() => error))

    await expect(mailer.send('password-reset', 'ada@example.com', RESET)).resolves.toBeUndefined()

    expect(logger.error).toHaveBeenCalledWith({ template: 'password-reset', err: logged }, 'Mail not sent')
    expect(JSON.stringify(logger.error.mock.calls)).not.toMatch(/ada@example\.com|secret-token/)
  })

  it('does not reject when the client throws', async () => {
    send.mockImplementation(() => {
      throw new Error('not connected')
    })

    await expect(mailer.send('welcome', 'ada@example.com', { name: 'Ada' })).resolves.toBeUndefined()
    expect(logger.error).toHaveBeenCalledWith({ template: 'welcome', err: { code: undefined, message: 'not connected' } }, 'Mail not sent')
  })
})
