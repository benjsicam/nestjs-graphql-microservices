import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common'
import { context } from '@opentelemetry/api'
import { suppressTracing } from '@opentelemetry/core'
import { PrismaPg } from '@prisma/adapter-pg'

import { PrismaClient } from '../generated/prisma/client'
import { databaseUrl } from './database-url'

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  constructor() {
    const url = new URL(databaseUrl())
    const schema = url.searchParams.get('schema') || 'public'

    url.searchParams.delete('schema')
    // `pgbouncer=true` is a Prisma query-engine flag that node-postgres does not
    // understand. It is not needed here: the pg driver adapter sends unnamed
    // statements, which PgBouncer's transaction pooling handles, and the schema
    // is qualified in each query instead of set with search_path.
    url.searchParams.delete('pgbouncer')

    super({ adapter: new PrismaPg({ connectionString: url.toString() }, { schema }) })
  }

  async onModuleInit(): Promise<void> {
    await this.$connect()
  }

  async onModuleDestroy(): Promise<void> {
    await this.$disconnect()
  }

  /** Whether the database answers. Not traced: probes ask every few seconds. */
  async isHealthy(): Promise<boolean> {
    try {
      // A Prisma query runs when awaited, so it is awaited within the untraced context
      await context.with(suppressTracing(context.active()), async () => await this.$queryRaw`SELECT 1`)

      return true
    } catch {
      return false
    }
  }
}
