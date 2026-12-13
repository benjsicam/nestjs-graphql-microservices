import { Controller, Get, Header, NotFoundException } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { renderGraphiQL } from 'graphql-yoga'

import { CSRF_HEADER } from './security'
import { ENV, NODE_ENVS } from '../commons/env.constants'

/**
 * GraphiQL on /graphiql, outside production, where introspection is off. The sample operations are in
 * examples.graphql.
 */
@Controller('graphiql')
export class GraphiQLController {
  private readonly page = renderGraphiQL({
    title: 'GraphiQL',
    endpoint: '/',
    subscriptionsProtocol: 'WS',
    // GraphiQL's requests are JSON, which needs no CSRF header, but its schema fetch may be a GET
    additionalHeaders: { [CSRF_HEADER]: 'graphiql' }
  })

  constructor(private readonly configService: ConfigService) {}

  @Get()
  @Header('content-type', 'text/html; charset=utf-8')
  render(): string {
    if (this.configService.get<string>(ENV.NODE_ENV) === NODE_ENVS.PRODUCTION) throw new NotFoundException()

    return this.page
  }
}
