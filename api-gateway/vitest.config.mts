import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { resolve } from 'node:path'

import swc from 'unplugin-swc'
import { defineConfig } from 'vitest/config'

// Tests compile with the same SWC options as `nest build` (.swcrc), which emit the decorator metadata Nest's
// dependency injection relies on. Vite gets ES modules instead of the CommonJS that the build writes.
const { jsc } = JSON.parse(readFileSync(resolve(import.meta.dirname, '.swcrc'), 'utf8'))

export default defineConfig({
  plugins: [swc.vite({ swcrc: false, tsconfigFile: false, jsc, module: { type: 'es6' } })],
  // graphql ships an ES build for bundlers (its "module" field) and a CommonJS one for Node (its "main" field), and
  // the two can't share schemas or errors. Vite would give the code under test the ES build while @nestjs/graphql and
  // Yoga, loaded by Node, use the CommonJS one, so point Vite at that one too.
  resolve: { alias: [{ find: /^graphql$/, replacement: createRequire(import.meta.url).resolve('graphql') }] },
  test: {
    include: ['src/**/*.spec.ts'],
    environment: 'node',
    coverage: {
      provider: 'v8',
      include: ['src/**/*.ts'],
      exclude: ['src/main.ts', 'src/instrumentation.ts', 'src/testing/**', 'src/**/*.spec.ts', 'src/**/*.interface.ts', 'src/**/*.dto.ts'],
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
