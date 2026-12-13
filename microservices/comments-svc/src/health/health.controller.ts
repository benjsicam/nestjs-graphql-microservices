import { Controller } from '@nestjs/common'
import { GrpcMethod } from '@nestjs/microservices'
import { from, Observable } from 'rxjs'

import { PrismaService } from '../prisma/prisma.service'
import { COMMENT_PACKAGE, COMMENTS_SERVICE } from '../comments/comments.constants'

/** The proto package of the standard gRPC health service, the service, and its methods. */
export const HEALTH_PACKAGE = 'grpc.health.v1'
export const HEALTH_SERVICE = 'Health'
export const HEALTH_METHODS = {
  CHECK: 'Check',
  WATCH: 'Watch'
} as const

export type ServingStatus = 'UNKNOWN' | 'SERVING' | 'NOT_SERVING' | 'SERVICE_UNKNOWN'

export interface IHealthCheckRequest {
  service?: string
}

export interface IHealthCheckResponse {
  status: ServingStatus
}

/**
 * Implements grpc.health.v1.Health so grpc_health_probe and Kubernetes gRPC probes can check the service.
 *
 * - '' (the whole server) and the service's own gRPC service name report readiness: SERVING only when the database answers.
 * - 'liveness' reports that the process is up, without touching the database, so a database outage
 *   takes pods out of rotation instead of restarting them.
 */
@Controller()
export class HealthController {
  static readonly LIVENESS = 'liveness'

  static readonly SERVICES = ['', `${COMMENT_PACKAGE}.${COMMENTS_SERVICE}`]

  constructor(private readonly prisma: PrismaService) {}

  @GrpcMethod(HEALTH_SERVICE, HEALTH_METHODS.CHECK)
  async check({ service = '' }: IHealthCheckRequest = {}): Promise<IHealthCheckResponse> {
    if (service === HealthController.LIVENESS) return { status: 'SERVING' }

    if (!HealthController.SERVICES.includes(service)) return { status: 'SERVICE_UNKNOWN' }

    return { status: (await this.prisma.isHealthy()) ? 'SERVING' : 'NOT_SERVING' }
  }

  @GrpcMethod(HEALTH_SERVICE, HEALTH_METHODS.WATCH)
  watch(request: IHealthCheckRequest): Observable<IHealthCheckResponse> {
    return from(this.check(request))
  }
}
