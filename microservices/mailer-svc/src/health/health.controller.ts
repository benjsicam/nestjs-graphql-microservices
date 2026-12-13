import { Controller } from '@nestjs/common'
import { GrpcMethod } from '@nestjs/microservices'
import { Observable, of } from 'rxjs'
import { MAILER_PACKAGE, MAILER_SERVICE } from '../mailer/mailer.constants'

/** The proto package of the standard gRPC health service, the service, and its methods. */
export const HEALTH_PACKAGE = 'grpc.health.v1'
export const HEALTH_SERVICE = 'Health'
export const HEALTH_METHODS = {
  CHECK: 'Check',
  WATCH: 'Watch'
} as const

/** The service name that probes ask for to check that the process is up. */
export const LIVENESS = 'liveness'

export type ServingStatus = 'UNKNOWN' | 'SERVING' | 'NOT_SERVING' | 'SERVICE_UNKNOWN'

export interface IHealthCheckRequest {
  service?: string
}

export interface IHealthCheckResponse {
  status: ServingStatus
}

/**
 * Implements grpc.health.v1.Health so grpc_health_probe and Kubernetes gRPC probes can check the service.
 * The mailer has no database; it is healthy whenever it is accepting gRPC calls.
 * SMTP reachability is deliberately not part of the check, so a mail-provider outage doesn't restart the pods.
 */
@Controller()
export class HealthController {
  static readonly SERVICES = ['', LIVENESS, `${MAILER_PACKAGE}.${MAILER_SERVICE}`]

  @GrpcMethod(HEALTH_SERVICE, HEALTH_METHODS.CHECK)
  check({ service = '' }: IHealthCheckRequest = {}): IHealthCheckResponse {
    return { status: HealthController.SERVICES.includes(service) ? 'SERVING' : 'SERVICE_UNKNOWN' }
  }

  @GrpcMethod(HEALTH_SERVICE, HEALTH_METHODS.WATCH)
  watch(request: IHealthCheckRequest): Observable<IHealthCheckResponse> {
    return of(this.check(request))
  }
}
