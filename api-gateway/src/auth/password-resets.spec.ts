import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { createHash } from 'crypto'

import { ConfigService } from '@nestjs/config'
import Redis from 'ioredis'
import RedisMock from 'ioredis-mock'

import { PASSWORD_RESET_TTL_MINUTES, PasswordResets, passwordResetUrl } from './password-resets'

describe('passwordResetUrl', () => {
  it.each(['https://app.example.com/reset-password', 'http://localhost:8080/reset?lang=en'])('takes %s', (value) => {
    expect(passwordResetUrl(value).toString()).toBe(value)
  })

  it.each([undefined, '', '/reset-password', 'not a url'])('refuses %j', (value) => {
    expect(() => passwordResetUrl(value)).toThrow('PASSWORD_RESET_URL must be the URL of the page where users choose a new password')
  })

  it.each(['javascript:alert(1)', 'ftp://example.com/reset'])('refuses the non-web URL %s', (value) => {
    expect(() => passwordResetUrl(value)).toThrow('PASSWORD_RESET_URL must be an http(s) URL')
  })
})

describe('PasswordResets', () => {
  let redis: Redis
  let resets: PasswordResets

  const tokenOf = (link: string): string => new URL(link).searchParams.get('token') as string

  beforeEach(async () => {
    redis = new RedisMock()
    await redis.flushall()
    resets = new PasswordResets(redis, { get: () => 'https://app.example.com/reset-password?lang=en' } as unknown as ConfigService)
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('makes a link to the reset page, with the account and a random token, which Redis keeps only hashed', async () => {
    const link = await resets.create('user-1')
    const token = tokenOf(link)

    expect(link).toBe(`https://app.example.com/reset-password?lang=en&token=${token}`)
    expect(token).toMatch(/^user-1\.[\w-]{43}$/)
    expect(tokenOf(await resets.create('user-2'))).not.toBe(token)

    expect(await redis.keys('*')).toEqual(expect.arrayContaining(['password-reset:user-1', 'password-reset:user-2']))
    expect(await redis.get('password-reset:user-1')).toBe(createHash('sha256').update(token).digest('base64url'))
    expect(await redis.pttl('password-reset:user-1')).toBeGreaterThan((PASSWORD_RESET_TTL_MINUTES - 1) * 60 * 1000)
  })

  it('gives the account of a token once', async () => {
    const token = tokenOf(await resets.create('user-1'))

    const claim = await resets.consume(token)

    expect(claim?.userId).toBe('user-1')
    expect(await resets.consume(token)).toBeNull()

    await claim?.release()

    expect(await redis.keys('*')).toEqual([])
    expect(await resets.consume(token)).toBeNull()
  })

  it('restores a used token, for the time it had left, after a reset that failed', async () => {
    const token = tokenOf(await resets.create('user-1'))

    await redis.pexpire('password-reset:user-1', 60 * 1000)

    const claim = await resets.consume(token)

    expect(await resets.consume(token)).toBeNull()

    await claim?.restore()

    expect(await redis.pttl('password-reset:user-1')).toBeLessThanOrEqual(60 * 1000)
    expect((await resets.consume(token))?.userId).toBe('user-1')
  })

  it('restores a used token only until it would have expired, however long the failed reset took', async () => {
    const token = tokenOf(await resets.create('user-1'))

    await redis.pexpire('password-reset:user-1', 60 * 1000)

    const claim = await resets.consume(token)

    await new Promise((resolve) => setTimeout(resolve, 100))
    await claim?.restore()

    expect(await redis.pttl('password-reset:user-1')).toBeLessThanOrEqual(60 * 1000 - 90)
  })

  it('does not restore a used token that was revoked during the reset', async () => {
    const token = tokenOf(await resets.create('user-1'))
    const claim = await resets.consume(token)

    await resets.revoke('user-1')
    await claim?.restore()

    expect(await redis.keys('*')).toEqual([])
    expect(await resets.consume(token)).toBeNull()
  })

  it('does not release a newer link', async () => {
    const claim = await resets.consume(tokenOf(await resets.create('user-1')))
    const newer = tokenOf(await resets.create('user-1'))

    await claim?.release()

    expect((await resets.consume(newer))?.userId).toBe('user-1')
  })

  it('does not restore a used token over a newer link', async () => {
    const claim = await resets.consume(tokenOf(await resets.create('user-1')))
    const newer = tokenOf(await resets.create('user-1'))

    await claim?.restore()

    expect((await resets.consume(newer))?.userId).toBe('user-1')
  })

  it.each(['made-up', '.abc', 'user-1', 'user-1.made-up', 'user-2.made-up'])('knows no other token (%s)', async (token) => {
    await resets.create('user-1')

    expect(await resets.consume(token)).toBeNull()
    expect(await redis.get('password-reset:user-1')).not.toBeNull()
  })

  it("does not take another account's token for its own", async () => {
    const token = tokenOf(await resets.create('user-1'))

    await resets.create('user-2')

    expect(await resets.consume(token.replace('user-1.', 'user-2.'))).toBeNull()
  })

  it('keeps one link per account: a new one replaces the previous', async () => {
    const first = tokenOf(await resets.create('user-1'))
    const second = tokenOf(await resets.create('user-1'))

    expect(await resets.consume(first)).toBeNull()
    expect((await resets.consume(second))?.userId).toBe('user-1')
  })

  it("revokes an account's link, and nothing when it has none", async () => {
    const token = tokenOf(await resets.create('user-1'))
    const other = tokenOf(await resets.create('user-2'))

    await resets.revoke('user-1')
    await resets.revoke('user-3')

    expect(await resets.consume(token)).toBeNull()
    expect((await resets.consume(other))?.userId).toBe('user-2')
  })
})
