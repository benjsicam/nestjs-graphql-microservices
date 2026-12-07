import { faker } from '@faker-js/faker'

import { QueryUtils } from './query.utils'

describe('QueryUtils', () => {
  const utils = new QueryUtils()

  it('builds filters', async () => {
    const filterBy = { author: faker.string.uuid() }

    await expect(utils.getFilters(filterBy)).resolves.toEqual({ where: filterBy })
    await expect(utils.getFilters(undefined)).resolves.toEqual({ where: {} })
  })

  it('builds ascending and descending order', async () => {
    await expect(utils.getOrder('createdAt')).resolves.toEqual({ orderBy: ['createdAt', 'ASC'] })
    await expect(utils.getOrder(' -createdAt ')).resolves.toEqual({ orderBy: ['createdAt', 'DESC'] })
    await expect(utils.getOrder('')).resolves.toEqual({})
  })

  it('builds cursors', async () => {
    const cursor = faker.string.alphanumeric(16)

    await expect(utils.getCursor(10, undefined, undefined, undefined)).resolves.toEqual({ limit: 10 })
    await expect(utils.getCursor(10, undefined, undefined, cursor)).resolves.toEqual({ limit: 10, after: cursor })
    await expect(utils.getCursor(undefined, 5, cursor, undefined)).resolves.toEqual({ limit: 5, before: cursor })
  })

  it('merges everything into a single query', async () => {
    const author = faker.string.uuid()

    await expect(utils.buildQuery({ author }, '-title', 20, undefined, undefined, undefined)).resolves.toEqual({
      where: { author },
      orderBy: ['title', 'DESC'],
      limit: 20
    })
  })
})
