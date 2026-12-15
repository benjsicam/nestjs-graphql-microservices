// OpenTelemetry patches the libraries it traces (http, Fastify, gRPC, Redis, DataLoader) as they are required, so it
// starts here, before main.ts requires any of them: keep this the first import of main.ts.
import { startTracing } from './tracing/tracing'

startTracing()
