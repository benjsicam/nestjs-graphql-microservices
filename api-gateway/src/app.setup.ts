import { fastifyCookie } from '@fastify/cookie'
import { fastifyHelmet } from '@fastify/helmet'
import { NestFastifyApplication } from '@nestjs/platform-fastify'

/**
 * The Fastify plugins of the application, shared by main.ts and the end-to-end tests. CORS is not here: only the
 * GraphQL endpoint takes cross-origin requests, and Yoga answers them (see graphql/security.ts).
 */
export const setupApp = async (app: NestFastifyApplication): Promise<NestFastifyApplication> => {
  await app.register(fastifyCookie)
  // Security headers (nosniff, frame denial, HSTS, ...). The only page, GraphiQL, loads its scripts from a CDN and
  // inline, so no Content-Security-Policy.
  await app.register(fastifyHelmet, { contentSecurityPolicy: false })

  return app
}
