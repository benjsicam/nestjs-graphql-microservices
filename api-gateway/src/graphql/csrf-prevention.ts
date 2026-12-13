import { FastifyReply, FastifyRequest } from 'fastify'

/** Content types a browser may send cross-site without a CORS preflight. */
const SIMPLE_CONTENT_TYPES = ['text/plain', 'application/x-www-form-urlencoded', 'multipart/form-data']

/** Headers a browser only sends cross-site after a CORS preflight. Apollo Server's names are kept for existing clients. */
const PREFLIGHT_HEADERS = ['x-mercurius-operation-name', 'mercurius-require-preflight', 'x-apollo-operation-name', 'apollo-require-preflight']

/**
 * The CSRF prevention Apollo Server applied: a GraphQL request that a browser could send from another site without a
 * CORS preflight (a form POST, or a GET without one of the headers above) is refused, so that it cannot act with the
 * user's cookies.
 *
 * Mercurius has a `csrfPrevention` option of its own, but it also checks the WebSocket upgrade of subscriptions, which
 * browsers cannot add headers to. This hook lets the upgrade through.
 */
export const csrfPrevention = async (request: FastifyRequest & { ws?: boolean }, reply: FastifyReply): Promise<void> => {
  // Set by @fastify/websocket, which Mercurius registers for subscriptions
  if (request.ws) return

  const contentType = (request.headers['content-type'] ?? '').split(';')[0].trim().toLowerCase()

  if (contentType !== '' && !SIMPLE_CONTENT_TYPES.includes(contentType)) return

  if (PREFLIGHT_HEADERS.some((header) => header in request.headers)) return

  await reply.code(400).send({
    data: null,
    errors: [
      {
        message:
          'This operation has been blocked as a potential Cross-Site Request Forgery (CSRF). ' +
          "Please either specify a 'content-type' header (with a type that is not one of " +
          SIMPLE_CONTENT_TYPES.join(', ') +
          ') or provide a non-empty value for one of the following headers: ' +
          PREFLIGHT_HEADERS.join(', ')
      }
    ]
  })
}
