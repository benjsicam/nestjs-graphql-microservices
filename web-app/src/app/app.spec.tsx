import { render, screen } from '@testing-library/react'
import { createMemoryRouter } from 'react-router'
import { describe, expect, it, vi } from 'vitest'

import { viewer } from '../testing/fixtures'
import { mockGraphQL, ok } from '../testing/graphql'
import { renderApp } from '../testing/render'
import { App } from './App'
import { Layout } from './Layout'
import { RouteErrorPage } from './ErrorPages'

describe('app', () => {
  it('shows a page for an unknown path', async () => {
    mockGraphQL()
    renderApp('/nowhere')

    expect(await screen.findByRole('heading', { name: 'Page not found' })).toBeInTheDocument()
  })

  it('offers a signed-in user their pages', async () => {
    mockGraphQL({ Me: () => ok({ me: viewer }) })
    renderApp('/nowhere')

    expect(await screen.findByRole('link', { name: 'Write' })).toHaveAttribute('href', '/posts/new')
    expect(screen.getByRole('link', { name: 'Your posts' })).toHaveAttribute('href', '/my-posts')
    expect(screen.getByRole('link', { name: viewer.name })).toHaveAttribute('href', '/account')
  })

  it('shows a page that failed as such', async () => {
    mockGraphQL()
    vi.spyOn(console, 'error').mockImplementation(() => undefined)

    const Broken = () => {
      throw new Error('Broken')
    }
    const router = createMemoryRouter([{ Component: Layout, ErrorBoundary: RouteErrorPage, children: [{ path: '/', Component: Broken }] }])

    render(<App router={router} />)

    expect(await screen.findByRole('heading', { name: 'This page stopped working' })).toBeInTheDocument()
  })

  it('shows the not found page for a route that throws a 404', async () => {
    mockGraphQL()
    const router = createMemoryRouter([
      {
        Component: Layout,
        ErrorBoundary: RouteErrorPage,
        children: [
          {
            path: '/',
            loader: () => {
              throw new Response('', { status: 404 })
            }
          }
        ]
      }
    ])

    render(<App router={router} />)

    expect(await screen.findByRole('heading', { name: 'Page not found' })).toBeInTheDocument()
  })
})
