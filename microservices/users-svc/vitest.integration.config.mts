// Runs the *.int-spec.ts suites against a real PostgreSQL database.
// Needs DATABASE_URL or the DB_* variables, and the migrations applied (npm run prisma:migrate).
import { defineConfig } from 'vitest/config'

import unit from './vitest.config.mts'

export default defineConfig({
  ...unit,
  test: {
    ...unit.test,
    include: ['src/**/*.int-spec.ts'],
    // The suites share one database
    fileParallelism: false
  }
})
