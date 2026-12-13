import { Injectable } from '@nestjs/common'
import { YogaDriver, YogaDriverConfig } from '@graphql-yoga/nestjs'
import { FastifyInstance } from 'fastify'
import { ExecutionArgs } from 'graphql'
import { useServer } from 'graphql-ws/use/ws'
import { WebSocketServer } from 'ws'

type Disposable = ReturnType<typeof useServer>

/**
 * GraphQL Yoga on Fastify, with subscriptions over WebSocket (the graphql-ws protocol) on the GraphQL endpoint.
 *
 * @graphql-yoga/nestjs only serves HTTP: since its v4 it leaves WebSockets to the application. The sockets are run by
 * graphql-ws, which hands every subscription to Yoga, so that it goes through the same plugins, context and error
 * handling as an HTTP request.
 */
@Injectable()
export class YogaWebSocketDriver extends YogaDriver<'fastify'> {
  private webSocketServer?: Disposable

  /**
   * Serves Yoga as @graphql-yoga/nestjs does, but in a Fastify context of its own that leaves request bodies unparsed,
   * so that Yoga reads them itself. Yoga is handed a body Fastify has already parsed as if it had been sent as JSON,
   * whatever its content type: a form POST would then pass as a JSON request, through CSRF prevention.
   */
  protected override registerFastify({ conditionalSchema, ...options }: YogaDriverConfig<'fastify'>): void {
    const app: FastifyInstance = this.httpAdapterHost.httpAdapter.getInstance()
    const yoga = this.createYogaServer<'fastify'>(conditionalSchema, options)

    app.register(async (instance) => {
      instance.removeAllContentTypeParsers()
      instance.addContentTypeParser('*', (_request, _payload, done) => done(null))

      instance.all(yoga.graphqlEndpoint, async (req, reply) => {
        const response = await yoga.handleNodeRequestAndResponse(req, reply, { req, reply })

        for (const [key, value] of response.headers.entries()) reply.header(key, value)

        return reply.status(response.status).send(response.body)
      })
    })
  }

  public override async start(options: YogaDriverConfig<'fastify'>): Promise<void> {
    await super.start(options)

    const yoga = this.yoga

    this.webSocketServer = useServer<Record<string, unknown>>(
      {
        execute: (args: any) => args.rootValue.execute(args),
        subscribe: (args: any) => args.rootValue.subscribe(args),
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
            rootValue: { execute, subscribe }
          }

          const errors = validate(args.schema, args.document)

          return errors.length ? errors : args
        }
      },
      // Fastify's server already exists, though it may not be listening yet
      new WebSocketServer({ server: this.httpAdapterHost.httpAdapter.getHttpServer(), path: yoga.graphqlEndpoint })
    )
  }

  // Closes the sockets of open subscriptions, which would otherwise keep the HTTP server from closing
  public override async stop(): Promise<void> {
    await this.webSocketServer?.dispose()
    await super.stop()
  }
}
