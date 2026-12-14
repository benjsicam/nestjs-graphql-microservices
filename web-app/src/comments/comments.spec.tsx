import { act, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { ERROR_CODES } from '../graphql/errors'
import { openSubscriptions, publish } from '../testing/fake-subscriptions'
import { comment, connection, post, viewer } from '../testing/fixtures'
import { failure, mockGraphQL, ok } from '../testing/graphql'
import { renderApp } from '../testing/render'

const signedIn = { Me: () => ok({ me: viewer }) }
const ownComment = comment('c2', { author: { id: viewer.id, name: viewer.name } })

const onPost = (comments: ReturnType<typeof comment>[], count = comments.length) => ({
  Post: () => ok({ post: post('p1', { author: { id: 'user-3', name: 'Ola Author' } }) }),
  PostComments: () => ok({ comments: connection(comments) }),
  CommentCount: () => ok({ commentCount: count })
})

const commentList = () => screen.getByRole('list')

describe('comments', () => {
  it('lists a post’s comments and loads more', async () => {
    const { callsOf } = mockGraphQL({
      ...onPost([], 2),
      PostComments: ({ after }) => ok({ comments: after ? connection([comment('c2')]) : connection([comment('c1')], true, 'after-c1') })
    })
    const { user } = renderApp('/posts/p1')

    expect(await screen.findByRole('heading', { name: '2 comments' })).toBeInTheDocument()
    expect(await screen.findByText('Comment c1')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Show more comments' }))
    expect(await screen.findByText('Comment c2')).toBeInTheDocument()
    expect(callsOf('PostComments')).toEqual([
      { post: 'p1', first: 20 },
      { post: 'p1', first: 20, after: 'after-c1' }
    ])
  })

  it('counts one comment', async () => {
    mockGraphQL(onPost([comment('c1')]))
    renderApp('/posts/p1')

    expect(await screen.findByRole('heading', { name: '1 comment' })).toBeInTheDocument()
  })

  it('asks a signed-out reader to log in to comment, then brings them back', async () => {
    mockGraphQL({ ...onPost([]), Login: () => ok({ login: { user: viewer } }) })
    const { user, router } = renderApp('/posts/p1')

    const prompt = (await screen.findByText(/to join the discussion/)).closest('p') as HTMLElement

    await user.click(within(prompt).getByRole('link', { name: 'Log in' }))
    await user.type(await screen.findByLabelText('Email'), viewer.email)
    await user.type(screen.getByLabelText('Password'), 'correct horse battery')
    await user.click(screen.getByRole('button', { name: 'Log in' }))

    expect(await screen.findByLabelText('Add a comment')).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/posts/p1')
  })

  it('shows why the comments did not load', async () => {
    mockGraphQL({ ...onPost([]), PostComments: () => failure(ERROR_CODES.BAD_USER_INPUT, 'Invalid cursor.') })
    renderApp('/posts/p1')

    expect(await screen.findByRole('alert')).toHaveTextContent('Invalid cursor.')
  })

  it('adds a comment', async () => {
    let count = 0
    const { callsOf } = mockGraphQL({
      ...signedIn,
      ...onPost([]),
      CommentCount: () => ok({ commentCount: count }),
      CreateComment: ({ data }) => {
        count = 1
        return ok({ createComment: { comment: { ...ownComment, text: data.text } } })
      }
    })
    const { user } = renderApp('/posts/p1')

    await user.type(await screen.findByLabelText('Add a comment'), 'Nice post')
    await user.click(screen.getByRole('button', { name: 'Post comment' }))

    expect(await within(await screen.findByRole('list')).findByText('Nice post')).toBeInTheDocument()
    expect(screen.getByLabelText('Add a comment')).toHaveValue('')
    expect(await screen.findByRole('heading', { name: '1 comment' })).toBeInTheDocument()
    expect(callsOf('CreateComment')).toEqual([{ data: { post: 'p1', text: 'Nice post' } }])
  })

  it('shows why a comment was not added', async () => {
    mockGraphQL({ ...signedIn, ...onPost([]), CreateComment: () => failure(ERROR_CODES.NOT_FOUND, 'Record not found.') })
    const { user } = renderApp('/posts/p1')

    await user.type(await screen.findByLabelText('Add a comment'), 'Nice post')
    await user.click(screen.getByRole('button', { name: 'Post comment' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Record not found.')
  })

  it('adds the comments others post as they arrive, marked', async () => {
    mockGraphQL({ ...signedIn, ...onPost([comment('c1')]) })
    renderApp('/posts/p1')

    await screen.findByText('Comment c1')
    expect(openSubscriptions('CommentAdded')).toEqual([{ post: 'p1' }])

    act(() => publish('CommentAdded', { commentAdded: comment('c3') }))
    act(() => publish('CommentAdded', { commentAdded: ownComment }))

    expect((await screen.findByText('Comment c3')).closest('li')).toHaveClass('is-fresh')
    expect((await screen.findByText('Comment c2')).closest('li')).not.toHaveClass('is-fresh')
    expect(within(commentList()).getAllByRole('listitem')).toHaveLength(3)
  })

  it('lets the author edit their comment', async () => {
    const { callsOf } = mockGraphQL({
      ...signedIn,
      ...onPost([comment('c1'), ownComment]),
      UpdateComment: ({ id, data }) => ok({ updateComment: { comment: { ...ownComment, id, text: data.text, updatedAt: '2026-12-02T00:00:00.000Z' } } })
    })
    const { user } = renderApp('/posts/p1')

    await screen.findByText('Comment c2')
    expect(screen.getAllByRole('button', { name: 'Edit' })).toHaveLength(1)

    await user.click(screen.getByRole('button', { name: 'Edit' }))
    await user.click(screen.getByRole('button', { name: 'Cancel' }))
    await user.click(screen.getByRole('button', { name: 'Edit' }))
    const field = screen.getByLabelText('Edit your comment')

    await user.clear(field)
    await user.type(field, 'Better words')
    await user.click(screen.getByRole('button', { name: 'Save comment' }))

    expect(await screen.findByText('Better words')).toBeInTheDocument()
    expect(screen.getByText(/\(edited\)/)).toBeInTheDocument()
    expect(screen.getByText('Comment c1')).toBeInTheDocument()
    expect(callsOf('UpdateComment')).toEqual([{ id: 'c2', data: { text: 'Better words' } }])
  })

  it('closes the editor even when the gateway returns no comment', async () => {
    mockGraphQL({ ...signedIn, ...onPost([ownComment]), UpdateComment: () => ok({ updateComment: { comment: null } }) })
    const { user } = renderApp('/posts/p1')

    await user.click(await screen.findByRole('button', { name: 'Edit' }))
    await user.click(screen.getByRole('button', { name: 'Save comment' }))

    expect(await screen.findByText('Comment c2')).toBeInTheDocument()
  })

  it('lets the author delete their comment, after confirming', async () => {
    const { callsOf } = mockGraphQL({ ...signedIn, ...onPost([comment('c1'), ownComment]), DeleteComment: () => ok({ deleteComment: { count: 1 } }) })
    const { user } = renderApp('/posts/p1')

    await user.click(await screen.findByRole('button', { name: 'Delete' }))
    await user.click(screen.getByRole('button', { name: 'Keep it' }))
    await user.click(screen.getByRole('button', { name: 'Delete' }))
    await user.click(screen.getByRole('button', { name: 'Delete comment' }))

    await screen.findByText('Comment c1')
    await act(async () => undefined)
    expect(screen.queryByText('Comment c2')).not.toBeInTheDocument()
    expect(callsOf('DeleteComment')).toEqual([{ id: 'c2' }])
  })
})
