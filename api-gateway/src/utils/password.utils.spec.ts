import { describe, expect, it } from 'vitest'

import { faker } from '@faker-js/faker'

import { PasswordUtils } from './password.utils'

describe('PasswordUtils', () => {
  const utils = new PasswordUtils()

  it('hashes a password that can then be verified', async () => {
    const password = faker.internet.password({ length: 12 })
    const hash = await utils.hash(password)

    expect(hash).not.toEqual(password)
    await expect(utils.compare(password, hash)).resolves.toBe(true)
    await expect(utils.compare(`${password}x`, hash)).resolves.toBe(false)
  })

  it('rejects passwords shorter than 8 characters', async () => {
    await expect(utils.hash('short')).rejects.toThrow('Password must be at least 8 characters.')
    await expect(utils.hash('')).rejects.toThrow('Password must be at least 8 characters.')
  })
})
