import { describe, expect, it } from 'vitest'

import { lastValueFrom } from 'rxjs'

import { HealthController } from './health.controller'

describe('HealthController', () => {
  const controller = new HealthController()

  it.each([undefined, {}, { service: '' }, { service: 'liveness' }, { service: 'mailer.MailerService' }])('reports SERVING for %p', (request) => {
    expect(controller.check(request)).toEqual({ status: 'SERVING' })
  })

  it('reports SERVICE_UNKNOWN for other services', () => {
    expect(controller.check({ service: 'other.Service' })).toEqual({ status: 'SERVICE_UNKNOWN' })
  })

  it('streams the current status on Watch', async () => {
    await expect(lastValueFrom(controller.watch({}))).resolves.toEqual({ status: 'SERVING' })
  })
})
