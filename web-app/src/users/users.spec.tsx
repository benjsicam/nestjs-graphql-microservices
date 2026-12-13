import { screen, waitFor } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { ERROR_CODES } from '../graphql/errors'
import { CREATED_AT, connection, otherUser, post, viewer } from '../testing/fixtures'
import { failure, mockGraphQL, ok } from '../testing/graphql'
import { renderApp } from '../testing/render'

const signedIn = { Me: () => ok({ me: viewer }) }
const profile = (posts: ReturnType<typeof connection>) => ({ user: { ...otherUser, createdAt: CREATED_AT, posts } })

describe('user page', () => {
  it('shows a user and their published posts', async () => {
    const { callsOf } = mockGraphQL({
      ...signedIn,
      UserProfile: ({ after }) => ok(profile(after ? connection([post('p2', { author: otherUser })]) : connection([post('p1', { author: otherUser })], true)))
    })
    const { user } = renderApp(`/users/${otherUser.id}`)

    expect(await screen.findByRole('heading', { name: otherUser.name })).toBeInTheDocument()
    expect(screen.getByText(/Writing here since/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Post p1' })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Show older posts' }))

    expect(await screen.findByRole('link', { name: 'Post p2' })).toBeInTheDocument()
    expect(callsOf('UserProfile')[0]).toEqual({ id: otherUser.id, first: 10 })
    await waitFor(() => expect(document.title).toBe(`${otherUser.name} | GraphQL Blog`))
  })

  it('says when they have published nothing', async () => {
    mockGraphQL({ ...signedIn, UserProfile: () => ok(profile(connection([]))) })
    renderApp(`/users/${otherUser.id}`)

    expect(await screen.findByText(`${otherUser.name} hasn't published anything yet.`)).toBeInTheDocument()
  })

  it('says when the user does not exist', async () => {
    mockGraphQL({ ...signedIn, UserProfile: () => failure(ERROR_CODES.NOT_FOUND, 'Record not found.') })
    renderApp('/users/gone')

    expect(await screen.findByRole('heading', { name: 'User not found' })).toBeInTheDocument()
  })

  it('shows other errors', async () => {
    mockGraphQL({ ...signedIn, UserProfile: () => failure(ERROR_CODES.BAD_USER_INPUT, 'Invalid id.') })
    renderApp('/users/bad')

    expect(await screen.findByRole('alert')).toHaveTextContent('Invalid id.')
  })
})
