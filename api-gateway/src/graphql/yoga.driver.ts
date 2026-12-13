import { randomUUID } from 'crypto'

import { Injectable } from '@nestjs/common'
import { YogaDriver, YogaDriverConfig } from '@graphql-yoga/nestjs'
import { FastifyInstance } from 'fastify'
import { ExecutionArgs } from 'graphql'
import { useServer } from 'graphql-ws/use/ws'
import { WebSocketServer } from 'ws'

import { requestContext } from '../logging/request-context'
import { BODY_LIMIT, isAllowedOrigin } from './security'

export type YogaWebSocketDriverConfig = YogaDriverConfig<'fastify'> & {
  /** Origins besides the gateway's own whose pages may open subscriptions (see security.ts) */
  allowedOrigins: string[]
}

type Disposable = ReturnType<typeof useServer>

/**
 * GraphQL Yoga on Fastify, with subscriptions over WebSocket (the graphql-ws protocol) on the GraphQL endpoint.
 *
 * HTTP requests: Yoga runs in a Fastify context of its own, whose only body parser reads the body as bytes, within
 * BODY_LIMIT, so that Yoga parses it itself and sees the content type the client sent. Yoga's CSRF prevention relies
 * on it: given a body Fastify had already parsed, Yoga would take any request for JSON.
 *
 * WebSockets: graphql-ws hands every operation to Yoga, so that it goes through the same plugins (limits, error
 * masking, introspection), context and schema as an HTTP request. Browsers send cookies with a WebSocket handshake
 * but no CORS preflight, so a handshake from a page on an origin that is not allowed is refused.
 */
@Injectable()
export class YogaWebSocketDriver extends YogaDriver<'fastify'> {
  private webSocketServer?: Disposable

  public override async start({ allowedOrigins, ...options }: YogaWebSocketDriverConfig): Promise<void> {
    await super.start(options)

    const yoga = this.yoga

    this.webSocketServer = useServer<Record<string, unknown>>(
      {
        // Each operation has a request id of its own, for its logs and the calls it makes to the microservices
        execute: (args: any) => requestContext.run({ requestId: args.rootValue.requestId }, () => args.rootValue.execute(args)),
        subscribe: (args: any) => requestContext.run({ requestId: args.rootValue.requestId }, () => args.rootValue.subscribe(args)),
        onSubscribe: async (ctx, _id, params) => {
          const { schema, execute, subscribe, contextFactory, parse, validate } = yoga.getEnveloped({
            ...ctx,
            req: ctx.extra.request,
            socket: ctx.extra.socket,
            params
          })

          const args: ExecutionArgs = {
            schema,
            operationName: params.operationName,
            document: parse(params.query),
            variableValues: params.variables,
            contextValue: await contextFactory(),
            rootValue: { execute, subscribe, requestId: randomUUID() }
          }

          const errors = validate(args.schema, args.document)

          return errors.length ? errors : args
        }
      },
      new WebSocketServer({
        // Fastify's server already exists, though it may not be listening yet
        server: this.httpAdapterHost.httpAdapter.getHttpServer(),
        path: yoga.graphqlEndpoint,
        maxPayload: BODY_LIMIT,
        verifyClient: ({ origin, req }) => isAllowedOrigin(origin, req.headers.host, allowedOrigins)
      })
    )
  }

  protected override registerFastify({ conditionalSchema, ...options }: YogaDriverConfig<'fastify'>): void {
    const app: FastifyInstance = this.httpAdapterHost.httpAdapter.getInstance()
    const yoga = this.createYogaServer<'fastify'>(conditionalSchema, options)

    app.register(async (instance) => {
      instance.removeAllContentTypeParsers()
      instance.addContentTypeParser('*', { parseAs: 'buffer', bodyLimit: BODY_LIMIT }, (_request, body, done) => done(null, body))

      instance.all(yoga.graphqlEndpoint, async (req, reply) => {
        // The resolvers, and the calls they make to the microservices, run with the request's id (see createAdapter)
        const response = await requestContext.run({ requestId: req.id }, () => yoga.handleNodeRequestAndResponse(req, reply, { req, reply }))

        // Whether a response may be shared depends on the Origin header (see security.ts)
        reply.header('vary', 'Origin')

        for (const [key, value] of response.headers.entries()) reply.header(key, value)

        return reply.status(response.status).send(response.body)
      })
    })
  }

  // Closes the sockets of open subscriptions, which would otherwise keep the HTTP server from closing
  public override async stop(): Promise<void> {
    await this.webSocketServer?.dispose()
    await super.stop()
  }
}
