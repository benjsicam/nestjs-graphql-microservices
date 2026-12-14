import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

import { GRAPHQL_PATH } from './src/graphql/graphql.constants.ts'

/** The gateway the dev server forwards GraphQL requests and subscriptions to. */
const GATEWAY_URL = process.env.GATEWAY_URL ?? 'http://localhost:3000'
const GATEWAY_ENDPOINT = '/'

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      [GRAPHQL_PATH]: {
        target: GATEWAY_URL,
        ws: true,
        // The Host header stays the dev server's, which is the page's origin: the gateway accepts a subscription's
        // WebSocket only from a page on its own host (or CORS_ORIGINS)
        changeOrigin: false,
        rewrite: (path) => GATEWAY_ENDPOINT + path.slice(GRAPHQL_PATH.length)
      }
    }
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['src/testing/setup.ts'],
    include: ['src/**/*.spec.{ts,tsx}'],
    restoreMocks: true,
    coverage: {
      provider: 'v8',
      include: ['src/**/*.{ts,tsx}'],
      exclude: ['src/main.tsx', 'src/graphql/generated/**', 'src/testing/**', 'src/**/*.spec.{ts,tsx}'],
      reporter: ['text', 'text-summary', 'lcov'],
      reportsDirectory: 'coverage',
      thresholds: {
        branches: 90,
        functions: 90,
        lines: 90,
        statements: 90
      }
    }
  }
})
