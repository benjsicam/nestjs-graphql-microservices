import { Injectable, Module, OnApplicationShutdown } from '@nestjs/common'

import { shutdownTracing } from './tracing'

/** Sends the spans still buffered before the process exits. */
@Injectable()
export class TracingShutdown implements OnApplicationShutdown {
  onApplicationShutdown(): Promise<void> {
    return shutdownTracing()
  }
}

/**
 * Flushes OpenTelemetry on shutdown (SIGTERM). The SDK itself starts before the application, in instrumentation.ts.
 */
@Module({ providers: [TracingShutdown] })
export class TracingModule {}
