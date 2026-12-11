import { defineConfig } from 'prisma/config'

// Kept self-contained so the Prisma CLI can run `migrate deploy` inside the
// production image, where the TypeScript sources are not available.
// Mirrors src/prisma/database-url.ts.
function databaseUrl(env: NodeJS.ProcessEnv = process.env): string {
  if (env.DATABASE_URL) return env.DATABASE_URL

  const user = encodeURIComponent(env.DB_USERNAME || 'postgres')
  const password = encodeURIComponent(env.DB_PASSWORD || '')
  const host = env.DB_HOST || 'localhost'
  const port = env.DB_PORT || '5432'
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
    url: databaseUrl()
  }
})
