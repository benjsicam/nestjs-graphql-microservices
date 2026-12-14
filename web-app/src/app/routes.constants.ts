import { generatePath } from 'react-router'

/** The paths of the app's pages. */
export const ROUTES = {
  HOME: '/',
  LOGIN: '/login',
  SIGNUP: '/signup',
  FORGOT_PASSWORD: '/forgot-password',
  // The gateway's PASSWORD_RESET_URL points here, with the token in RESET_TOKEN_PARAM
  RESET_PASSWORD: '/reset-password',
  ACCOUNT: '/account',
  MY_POSTS: '/my-posts',
  NEW_POST: '/posts/new',
  POST: '/posts/:id',
  EDIT_POST: '/posts/:id/edit',
  USER: '/users/:id'
} as const

/** The query parameters the pages read. */
export const SEARCH_PARAMS = {
  /** The feed's search */
  QUERY: 'q',
  /** The token of a password reset link */
  RESET_TOKEN: 'token'
} as const

export const postPath = (id: string): string => generatePath(ROUTES.POST, { id })

export const editPostPath = (id: string): string => generatePath(ROUTES.EDIT_POST, { id })

export const userPath = (id: string): string => generatePath(ROUTES.USER, { id })
