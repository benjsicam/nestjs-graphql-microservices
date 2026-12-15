import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

import swc from 'unplugin-swc'
import { defineConfig } from 'vitest/config'

// Tests compile with the same SWC options as `nest build` (.swcrc), which emit the decorator metadata Nest's
// dependency injection relies on. Vite gets ES modules instead of the CommonJS that the build writes.
const { jsc } = JSON.parse(readFileSync(resolve(import.meta.dirname, '.swcrc'), 'utf8'))

export default defineConfig({
  plugins: [swc.vite({ swcrc: false, tsconfigFile: false, jsc, module: { type: 'es6' } })],
  test: {
    include: ['src/**/*.spec.ts'],
    environment: 'node',
    coverage: {
      provider: 'v8',
      include: ['src/**/*.ts'],
      exclude: ['src/main.ts', 'src/instrumentation.ts', 'src/testing/**', 'src/generated/**', 'src/**/*.spec.ts', 'src/**/*.int-spec.ts', 'src/**/*.interface.ts', 'src/**/*.dto.ts'],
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
