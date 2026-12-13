import { describe, expect, it } from 'vitest'

import { Test } from '@nestjs/testing'

import { AppModule } from './app.module'
import { CACHE_REDIS } from './cache/entity-cache'
import { HealthController } from './health/health.controller'
import { PrismaService } from './prisma/prisma.service'

describe('AppModule', () => {
  it.each(['production', 'development'])('wires the application together (%s)', async (env) => {
    process.env.NODE_ENV = env

    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile()

    expect(moduleRef.get(HealthController)).toBeInstanceOf(HealthController)
    expect(typeof moduleRef.get(PrismaService).isHealthy).toBe('function')
    // Not connected until the application starts
    expect(moduleRef.get(CACHE_REDIS)).toEqual(expect.objectContaining({ status: 'wait', options: expect.objectContaining({ keyPrefix: 'comments-svc:', lazyConnect: true }) }))
  })
})
