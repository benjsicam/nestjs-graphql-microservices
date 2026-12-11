import { databaseUrl } from './database-url'

describe('databaseUrl', () => {
  it('prefers DATABASE_URL', () => {
    expect(databaseUrl({ DATABASE_URL: 'postgresql://u:p@h:1/d', DB_HOST: 'x' })).toBe('postgresql://u:p@h:1/d')
  })

  it('builds the URL from the DB_* variables', () => {
    expect(databaseUrl({ DB_HOST: 'db', DB_PORT: '6543', DB_USERNAME: 'me', DB_PASSWORD: 'p@ss/word', DB_DATABASE: 'app', DB_SCHEMA: 'tenant' })).toBe('postgresql://me:p%40ss%2Fword@db:6543/app?schema=tenant')
  })

  it('falls back to defaults', () => {
    expect(databaseUrl({})).toBe('postgresql://postgres:@localhost:5432/postgres?schema=public')
  })
})
