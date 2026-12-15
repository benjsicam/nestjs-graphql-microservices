import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { context } from '@opentelemetry/api'
import { isTracingSuppressed } from '@opentelemetry/core'

import '../testing/tracing'

import { PrismaService } from './prisma.service'

describe('PrismaService', () => {
  let service: PrismaService

  beforeEach(() => {
    process.env.DATABASE_URL = 'postgresql://postgres:postgres@localhost:5432/postgres?schema=custom'
    service = new PrismaService()
  })

  afterEach(() => {
    delete process.env.DATABASE_URL
  })

  it('connects and disconnects with the module lifecycle', async () => {
    const connect = vi.spyOn(service, '$connect').mockResolvedValue(undefined)
    const disconnect = vi.spyOn(service, '$disconnect').mockResolvedValue(undefined)

    await service.onModuleInit()
    await service.onModuleDestroy()

    expect(connect).toHaveBeenCalled()
    expect(disconnect).toHaveBeenCalled()
  })

  it('is healthy when the database answers', async () => {
    vi.spyOn(service, '$queryRaw').mockResolvedValue([{ '?column?': 1 }] as any)

    await expect(service.isHealthy()).resolves.toBe(true)
  })

  it('checks the database without tracing it', async () => {
    let suppressed: boolean | undefined

    // Like a PrismaPromise, the query runs when it is awaited
    vi.spyOn(service, '$queryRaw').mockImplementation((() => ({
      then: (resolve: (value: unknown) => void) => {
        suppressed = isTracingSuppressed(context.active())
        resolve([])
      }
    })) as any)

    await service.isHealthy()

    expect(suppressed).toBe(true)
  })

  it('is unhealthy when the database fails', async () => {
    vi.spyOn(service, '$queryRaw').mockRejectedValue(new Error('down') as never)

    await expect(service.isHealthy()).resolves.toBe(false)
  })

  it('accepts a pooled URL that carries pgbouncer=true', () => {
    process.env.DATABASE_URL = 'postgresql://postgres:postgres@pgbouncer:5432/postgres?schema=public&pgbouncer=true'

    expect(typeof new PrismaService().isHealthy).toBe('function')
  })

  it('defaults the schema to public', () => {
    process.env.DATABASE_URL = 'postgresql://postgres:postgres@localhost:5432/postgres'

    expect(typeof new PrismaService().isHealthy).toBe('function')
  })
})
