// Runs the *.int-spec.ts suites against a real PostgreSQL database.
// Needs DATABASE_URL or the DB_* variables, and the migrations applied (npm run prisma:migrate).
const { readFileSync } = require('node:fs')

// Jest uses the same SWC options as `nest build`. They are passed in, not left for SWC to find, so that
// @swc/jest's cache key changes whenever .swcrc does.
const { $schema, ...swcOptions } = JSON.parse(readFileSync(`${__dirname}/.swcrc`, 'utf8'))

module.exports = {
  setupFilesAfterEnv: ['jest-extended/all'],
  testRegex: '\\.int-spec\\.ts$',
  rootDir: 'src',
  transform: {
    '^.+\\.(t|j)s$': ['@swc/jest', { ...swcOptions, swcrc: false }]
  },
  testEnvironment: 'node',
  maxWorkers: 1
}
