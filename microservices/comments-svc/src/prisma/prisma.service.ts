import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common'
import { PrismaPg } from '@prisma/adapter-pg'

import { PrismaClient } from '../generated/prisma/client'
import { databaseUrl } from './database-url'

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  constructor() {
    const url = new URL(databaseUrl())
    const schema = url.searchParams.get('schema') || 'public'

    url.searchParams.delete('schema')

    super({ adapter: new PrismaPg({ connectionString: url.toString() }, { schema }) })
  }

  async onModuleInit(): Promise<void> {
    await this.$connect()
  }

  async onModuleDestroy(): Promise<void> {
    await this.$disconnect()
  }

  async isHealthy(): Promise<boolean> {
    try {
      await this.$queryRaw`SELECT 1`

      return true
    } catch {
      return false
    }
  }
}
