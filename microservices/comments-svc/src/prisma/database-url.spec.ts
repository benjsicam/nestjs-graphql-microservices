import { describe, expect, it } from 'vitest'

import { databaseUrl, directDatabaseUrl } from './database-url'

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

  it('treats empty host and port as unset', () => {
    expect(databaseUrl({ DB_HOST: '', DB_PORT: '' })).toBe('postgresql://postgres:@localhost:5432/postgres?schema=public')
  })
})

describe('directDatabaseUrl', () => {
  it('prefers DIRECT_DATABASE_URL', () => {
    expect(directDatabaseUrl({ DIRECT_DATABASE_URL: 'postgresql://u:p@db:5432/d', DATABASE_URL: 'postgresql://u:p@pgbouncer:5432/d', DB_DIRECT_HOST: 'x' })).toBe('postgresql://u:p@db:5432/d')
  })

  it('swaps in DB_DIRECT_HOST and DB_DIRECT_PORT, keeping the other DB_* variables', () => {
    expect(directDatabaseUrl({ DB_HOST: 'pgbouncer', DB_PORT: '6432', DB_DIRECT_HOST: 'db', DB_DIRECT_PORT: '5432', DB_USERNAME: 'me', DB_PASSWORD: 'pw', DB_DATABASE: 'app', DB_SCHEMA: 'tenant' })).toBe('postgresql://me:pw@db:5432/app?schema=tenant')
  })

  it('keeps DB_PORT when DB_DIRECT_PORT is not set', () => {
    expect(directDatabaseUrl({ DB_HOST: 'pgbouncer', DB_PORT: '5433', DB_DIRECT_HOST: 'db' })).toBe('postgresql://postgres:@db:5433/postgres?schema=public')
  })

  it('falls back to the runtime URL without a pooler', () => {
    expect(directDatabaseUrl({ DATABASE_URL: 'postgresql://u:p@h:1/d' })).toBe('postgresql://u:p@h:1/d')
    expect(directDatabaseUrl({ DB_HOST: 'db' })).toBe('postgresql://postgres:@db:5432/postgres?schema=public')
  })

  it('reads process.env by default', () => {
    const saved = process.env.DIRECT_DATABASE_URL

    process.env.DIRECT_DATABASE_URL = 'postgresql://u:p@db:5432/d'

    try {
      expect(directDatabaseUrl()).toBe('postgresql://u:p@db:5432/d')
    } finally {
      if (saved === undefined) delete process.env.DIRECT_DATABASE_URL
      else process.env.DIRECT_DATABASE_URL = saved
    }
  })
})
