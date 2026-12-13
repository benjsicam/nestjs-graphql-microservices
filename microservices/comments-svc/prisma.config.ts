import { defineConfig } from 'prisma/config'

// Kept self-contained so the Prisma CLI can run `migrate deploy` inside the
// production image, where the TypeScript sources are not available.
// Mirrors directDatabaseUrl() in src/prisma/database-url.ts.
//
// The CLI always gets a direct connection to Postgres, never PgBouncer: Prisma
// Migrate holds a session-level advisory lock and needs one server session for
// the whole run, which transaction pooling does not provide. The application
// itself connects through the pooled URL (see src/prisma/prisma.service.ts).
function directDatabaseUrl(env: NodeJS.ProcessEnv = process.env): string {
  if (env.DIRECT_DATABASE_URL) return env.DIRECT_DATABASE_URL
  if (!env.DB_DIRECT_HOST && env.DATABASE_URL) return env.DATABASE_URL

  const user = encodeURIComponent(env.DB_USERNAME || 'postgres')
  const password = encodeURIComponent(env.DB_PASSWORD || '')
  const host = env.DB_DIRECT_HOST || env.DB_HOST || 'localhost'
  const port = (env.DB_DIRECT_HOST && env.DB_DIRECT_PORT) || env.DB_PORT || '5432'
  const database = env.DB_DATABASE || 'postgres'
  const schema = env.DB_SCHEMA || 'public'

  return `postgresql://${user}:${password}@${host}:${port}/${database}?schema=${encodeURIComponent(schema)}`
}

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: {
    path: 'prisma/migrations'
  },
  datasource: {
    url: directDatabaseUrl()
  }
})
