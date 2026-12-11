import { Observable } from 'rxjs'

export type ServingStatus = 'UNKNOWN' | 'SERVING' | 'NOT_SERVING' | 'SERVICE_UNKNOWN'

export interface IHealthService {
  check(request: { service?: string }): Observable<{ status: ServingStatus }>
}

export interface IReadiness {
  status: 'ok' | 'error'
  services: Record<string, ServingStatus | 'UNREACHABLE'>
}
