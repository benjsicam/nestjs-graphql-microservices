import { Controller, Get, Inject, OnModuleInit, ServiceUnavailableException } from '@nestjs/common'
import { ClientGrpcProxy } from '@nestjs/microservices'
import { PinoLogger } from 'nestjs-pino'
import { catchError, firstValueFrom, map, of, timeout } from 'rxjs'

import { HEALTH_SERVICE, LIVENESS_PATH, READINESS_PATH } from './health.constants'
import { IHealthService, IReadiness } from './health.interface'

export const HEALTH_CLIENTS = 'HealthCheckClients'

/**
 * HTTP health endpoints for docker compose and Kubernetes.
 *
 * GET /healthz is liveness: the gateway process is up and serving HTTP.
 * GET /readyz is readiness: every backend answers grpc.health.v1 Check with SERVING.
 */
@Controller()
export class HealthController implements OnModuleInit {
  static readonly TIMEOUT_MS = 3000

  private services: Record<string, IHealthService> = {}

  constructor(
    @Inject(HEALTH_CLIENTS) private readonly clients: Record<string, ClientGrpcProxy>,
    private readonly logger: PinoLogger
  ) {
    logger.setContext(HealthController.name)
  }

  onModuleInit(): void {
    this.services = Object.fromEntries(Object.entries(this.clients).map(([name, client]) => [name, client.getService<IHealthService>(HEALTH_SERVICE)]))
  }

  @Get(LIVENESS_PATH)
  healthz(): { status: 'ok' } {
    return { status: 'ok' }
  }

  @Get(READINESS_PATH)
  async readyz(): Promise<IReadiness> {
    const entries = await Promise.all(
      Object.entries(this.services).map(async ([name, service]) => {
        const status = await firstValueFrom(
          service.check({ service: '' }).pipe(
            timeout(HealthController.TIMEOUT_MS),
            map(({ status }) => status),
            catchError((error: unknown) => {
              this.logger.warn({ err: error, backend: name }, 'Health check failed')

              return of('UNREACHABLE' as const)
            })
          )
        )

        return [name, status] as const
      })
    )

    const services = Object.fromEntries(entries)
    const ready = entries.every(([, status]) => status === 'SERVING')

    // Probes do not log their requests (see UNLOGGED_PATHS), so a gateway that is not ready says why here
    if (!ready) {
      this.logger.warn({ services }, 'Not ready')
      throw new ServiceUnavailableException({ status: 'error', services })
    }

    return { status: 'ok', services }
  }
}
