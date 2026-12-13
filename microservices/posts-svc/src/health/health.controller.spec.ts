import { beforeEach, describe, expect, it, vi, type Mock } from 'vitest'

import { lastValueFrom } from 'rxjs'

import { PrismaService } from '../prisma/prisma.service'
import { HealthController } from './health.controller'

describe('HealthController', () => {
  let prisma: { isHealthy: Mock }
  let controller: HealthController

  beforeEach(() => {
    prisma = { isHealthy: vi.fn().mockResolvedValue(true) }
    controller = new HealthController(prisma as unknown as PrismaService)
  })

  it.each([undefined, {}, { service: '' }, { service: HealthController.SERVICES[1] }])('reports SERVING for %p', async (request) => {
    await expect(controller.check(request)).resolves.toEqual({ status: 'SERVING' })
  })

  it('reports NOT_SERVING when the database is down', async () => {
    prisma.isHealthy.mockResolvedValue(false)

    await expect(controller.check({})).resolves.toEqual({ status: 'NOT_SERVING' })
  })

  it('reports liveness without checking the database', async () => {
    prisma.isHealthy.mockResolvedValue(false)

    await expect(controller.check({ service: 'liveness' })).resolves.toEqual({ status: 'SERVING' })
    expect(prisma.isHealthy).not.toHaveBeenCalled()
  })

  it('reports SERVICE_UNKNOWN for other services', async () => {
    await expect(controller.check({ service: 'other.Service' })).resolves.toEqual({ status: 'SERVICE_UNKNOWN' })
    expect(prisma.isHealthy).not.toHaveBeenCalled()
  })

  it('streams the current status on Watch', async () => {
    await expect(lastValueFrom(controller.watch({}))).resolves.toEqual({ status: 'SERVING' })
  })
})
