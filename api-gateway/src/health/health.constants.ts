/** The proto package of the standard gRPC health service, and the service. */
export const HEALTH_PACKAGE = 'grpc.health.v1'
export const HEALTH_SERVICE = 'Health'

/** The methods of the gRPC health service. */
export const HEALTH_METHODS = {
  CHECK: 'Check',
  WATCH: 'Watch'
} as const

/** The routes of the liveness and readiness probes. */
export const LIVENESS_PATH = 'healthz'
export const READINESS_PATH = 'readyz'
