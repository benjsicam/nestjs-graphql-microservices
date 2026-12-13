/**
 * Builds the PostgreSQL connection string the service uses at runtime.
 *
 * DATABASE_URL wins when it is set. Otherwise the URL is assembled from the
 * DB_* variables the services have always used, so existing docker-compose,
 * Kubernetes and CI configuration keeps working.
 *
 * When PgBouncer sits in front of Postgres, this is the pooled address
 * (DB_HOST/DB_PORT point at PgBouncer).
 */
export function databaseUrl(env: NodeJS.ProcessEnv = process.env): string {
  if (env.DATABASE_URL) return env.DATABASE_URL

  return buildUrl(env, env.DB_HOST, env.DB_PORT)
}

/**
 * Builds the connection string for the Prisma CLI (`prisma migrate deploy`).
 *
 * Migrations need a direct connection to Postgres: the schema engine holds a
 * session-level advisory lock and expects to keep one server session, which a
 * transaction-mode pooler such as PgBouncer does not guarantee.
 *
 * DIRECT_DATABASE_URL wins, then DB_DIRECT_HOST/DB_DIRECT_PORT with the other
 * DB_* variables. Without either it falls back to {@link databaseUrl}, which is
 * right when there is no pooler.
 */
export function directDatabaseUrl(env: NodeJS.ProcessEnv = process.env): string {
  if (env.DIRECT_DATABASE_URL) return env.DIRECT_DATABASE_URL
  if (!env.DB_DIRECT_HOST) return databaseUrl(env)

  return buildUrl(env, env.DB_DIRECT_HOST, env.DB_DIRECT_PORT || env.DB_PORT)
}

function buildUrl(env: NodeJS.ProcessEnv, host?: string, port?: string): string {
  const user = encodeURIComponent(env.DB_USERNAME || 'postgres')
  const password = encodeURIComponent(env.DB_PASSWORD || '')
  const database = env.DB_DATABASE || 'postgres'
  const schema = env.DB_SCHEMA || 'public'

  return `postgresql://${user}:${password}@${host || 'localhost'}:${port || '5432'}/${database}?schema=${encodeURIComponent(schema)}`
}
