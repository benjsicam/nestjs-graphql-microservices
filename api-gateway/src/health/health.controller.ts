import { Controller, Get, Inject, OnModuleInit, ServiceUnavailableException } from '@nestjs/common'
import { ClientGrpcProxy } from '@nestjs/microservices'
import { catchError, firstValueFrom, map, of, timeout } from 'rxjs'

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

  constructor(@Inject(HEALTH_CLIENTS) private readonly clients: Record<string, ClientGrpcProxy>) {}

  onModuleInit(): void {
    this.services = Object.fromEntries(Object.entries(this.clients).map(([name, client]) => [name, client.getService<IHealthService>('Health')]))
  }

  @Get('healthz')
  healthz(): { status: 'ok' } {
    return { status: 'ok' }
  }

  @Get('readyz')
  async readyz(): Promise<IReadiness> {
    const entries = await Promise.all(
      Object.entries(this.services).map(async ([name, service]) => {
        const status = await firstValueFrom(
          service.check({ service: '' }).pipe(
            timeout(HealthController.TIMEOUT_MS),
            map(({ status }) => status),
            catchError(() => of('UNREACHABLE' as const))
          )
        )

        return [name, status] as const
      })
    )

    const services = Object.fromEntries(entries)
    const ready = entries.every(([, status]) => status === 'SERVING')

    if (!ready) throw new ServiceUnavailableException({ status: 'error', services })

    return { status: 'ok', services }
  }
}
