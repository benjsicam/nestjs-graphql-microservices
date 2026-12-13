import { describe, expect, it } from 'vitest'

import { Test } from '@nestjs/testing'

import { AppModule } from './app.module'
import { HealthController } from './health/health.controller'
import { MailerController } from './mailer/mailer.controller'

describe('AppModule', () => {
  it.each(['production', 'development'])('wires the application together (%s)', async (env) => {
    process.env.NODE_ENV = env
    process.env.SMTP_SECURE = 'false'

    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile()

    expect(moduleRef.get(HealthController)).toBeInstanceOf(HealthController)
    expect(moduleRef.get(MailerController)).toBeInstanceOf(MailerController)
  })
})
