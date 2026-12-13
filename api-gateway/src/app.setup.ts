import { fastifyCookie } from '@fastify/cookie'
import { fastifyHelmet } from '@fastify/helmet'
import { FastifyAdapter, NestFastifyApplication } from '@nestjs/platform-fastify'
import { IncomingMessage } from 'http'

import { REQUEST_ID_KEY, requestIdFrom } from './logging/request-context'

/**
 * Which proxies to believe about the client's address (X-Forwarded-For), from TRUST_PROXY: unset or "false", none
 * (the client is the peer); a number, that many hops (1: the address the nearest proxy appended); otherwise a
 * comma-separated list of proxy addresses or CIDRs. Rate limits are per client address, so behind a load balancer
 * or the Gateway API's data plane, this must be set, or every client shares the proxy's limits; and only to proxies
 * that set the header, or clients can pick their own address.
 */
export const trustProxy = (value = ''): boolean | string | ((address: string, hop: number) => boolean) => {
  if (value === '' || value === 'false') return false
  if (value === 'true') return true

  // Hop 0 is the peer, hop 1 the address it forwarded, and so on (what Fastify does with a number)
  return /^\d+$/.test(value) ? (_: string, hop: number) => hop < Number(value) : value
}

/**
 * The id of a request, which its log lines, the calls it makes to the microservices, its errors and its response
 * (the X-Request-Id header) carry: the one a proxy in front of the gateway (or the client) sent in X-Request-Id, if it
 * is usable, or a new one.
 */
export const genReqId = (req: IncomingMessage): string => requestIdFrom(req.headers[REQUEST_ID_KEY])

/** The Fastify adapter of the application, shared by main.ts and the end-to-end tests. Reads TRUST_PROXY. */
export const createAdapter = (): FastifyAdapter => new FastifyAdapter({ trustProxy: trustProxy(process.env.TRUST_PROXY), genReqId })

/**
 * The Fastify plugins of the application, shared by main.ts and the end-to-end tests. CORS is not here: only the
 * GraphQL endpoint takes cross-origin requests, and Yoga answers them (see graphql/security.ts).
 */
export const setupApp = async (app: NestFastifyApplication): Promise<NestFastifyApplication> => {
  await app.register(fastifyCookie)
  // Security headers (nosniff, frame denial, HSTS, ...). The only page, GraphiQL, loads its scripts from a CDN and
  // inline, so no Content-Security-Policy.
  await app.register(fastifyHelmet, { contentSecurityPolicy: false })
  app
    .getHttpAdapter()
    .getInstance()
    .addHook('onRequest', async (request, reply) => {
      // Every response tells its request id, for a client to quote when it reports a problem
      reply.header(REQUEST_ID_KEY, request.id)
      // The request log sees the Node request only, so it gets the client's address from here (see TRUST_PROXY)
      Object.assign(request.raw, { clientIp: request.ip })
    })

  return app
}
