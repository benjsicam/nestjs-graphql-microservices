import { graphql } from './generated'
import type { TypedDocumentString } from './generated/graphql'
import { GraphQLRequestError, isUnauthenticated } from './errors'
import { GRAPHQL_PATH } from './graphql.constants'

/** The content types a GraphQL over HTTP server may answer with, the newer first. */
const ACCEPT = 'application/graphql-response+json, application/json'
const CONTENT_TYPE = 'application/json'

/** Trades the refresh token cookie for new token cookies, when the access token has expired (after 30 minutes). */
export const REFRESH_TOKEN = graphql(`
  mutation RefreshToken {
    refreshToken {
      user {
        id
      }
    }
  }
`)

interface GraphQLResponse<TResult> {
  data?: TResult | null
  errors?: GraphQLRequestError['errors']
}

const send = async <TResult, TVariables>(document: TypedDocumentString<TResult, TVariables>, variables?: TVariables): Promise<TResult> => {
  let response: Response

  try {
    response = await fetch(GRAPHQL_PATH, {
      method: 'POST',
      // JSON passes the gateway's CSRF prevention; the auth cookies go along as the request is same-origin
      headers: { accept: ACCEPT, 'content-type': CONTENT_TYPE },
      credentials: 'same-origin',
      body: JSON.stringify({ query: document.toString(), variables })
    })
  } catch {
    throw new GraphQLRequestError([])
  }

  const body: GraphQLResponse<TResult> | null = await response.json().catch(() => null)

  if (!body) throw new GraphQLRequestError([], response.status)

  if (body.errors?.length || !body.data) throw new GraphQLRequestError(body.errors ?? [], response.status)

  return body.data
}

let refreshing: Promise<boolean> | undefined

/**
 * Refreshes the session once, however many requests found the access token expired at the same time: a refresh token
 * works only once, and a second use would end the session.
 */
export const refreshSession = (): Promise<boolean> => {
  refreshing ??= send(REFRESH_TOKEN)
    .then(() => true)
    .catch(() => false)
    .finally(() => {
      refreshing = undefined
    })

  return refreshing
}

/**
 * Sends a GraphQL operation and resolves with its data, or rejects with a GraphQLRequestError. An operation refused
 * for want of a valid access token is sent again once the session is refreshed, if it can be.
 */
export const request = async <TResult, TVariables>(document: TypedDocumentString<TResult, TVariables>, variables?: TVariables): Promise<TResult> => {
  try {
    return await send(document, variables)
  } catch (error) {
    if (!isUnauthenticated(error) || !(await refreshSession())) throw error

    return send(document, variables)
  }
}
