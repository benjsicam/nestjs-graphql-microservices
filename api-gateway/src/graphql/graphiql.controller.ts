import { Controller, Get, Header } from '@nestjs/common'
import { renderGraphiQL } from 'graphql-yoga'

/**
 * Yoga's GraphiQL, on /graphiql rather than on the API's own path. The sample operations are in examples.graphql.
 */
@Controller('graphiql')
export class GraphiQLController {
  private readonly page = renderGraphiQL({
    title: 'GraphiQL',
    endpoint: '/',
    // Subscriptions are served over graphql-ws, not Yoga's default of server-sent events
    subscriptionsProtocol: 'WS'
  })

  @Get()
  @Header('content-type', 'text/html; charset=utf-8')
  render(): string {
    return this.page
  }
}
