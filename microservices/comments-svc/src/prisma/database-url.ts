/**
 * Builds the PostgreSQL connection string.
 *
 * DATABASE_URL wins when it is set. Otherwise the URL is assembled from the
 * DB_* variables the services have always used, so existing docker-compose,
 * Kubernetes and CI configuration keeps working.
 */
export function databaseUrl(env: NodeJS.ProcessEnv = process.env): string {
  if (env.DATABASE_URL) return env.DATABASE_URL

  const user = encodeURIComponent(env.DB_USERNAME || 'postgres')
  const password = encodeURIComponent(env.DB_PASSWORD || '')
  const host = env.DB_HOST || 'localhost'
  const port = env.DB_PORT || '5432'
  const database = env.DB_DATABASE || 'postgres'
  const schema = env.DB_SCHEMA || 'public'

  return `postgresql://${user}:${password}@${host}:${port}/${database}?schema=${encodeURIComponent(schema)}`
}
