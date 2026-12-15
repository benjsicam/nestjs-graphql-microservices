/** The proto package of the standard gRPC health service, the service, and its methods. */
export const HEALTH_PACKAGE = 'grpc.health.v1'
export const HEALTH_SERVICE = 'Health'
export const HEALTH_METHODS = {
  CHECK: 'Check',
  WATCH: 'Watch'
} as const
