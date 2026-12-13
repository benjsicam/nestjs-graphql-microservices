const { readFileSync } = require('node:fs')

// Jest uses the same SWC options as `nest build`. They are passed in, not left for SWC to find, so that
// @swc/jest's cache key changes whenever .swcrc does.
const { $schema, ...swcOptions } = JSON.parse(readFileSync(`${__dirname}/.swcrc`, 'utf8'))

module.exports = {
  setupFilesAfterEnv: ['jest-extended/all'],
  coverageThreshold: {
    global: {
      branches: 90,
      functions: 90,
      lines: 90,
      statements: 90
    }
  },
  collectCoverageFrom: ['**/*.ts', '!main.ts', '!generated/**', '!**/*.spec.ts', '!**/*.int-spec.ts', '!**/*.interface.ts', '!**/*.dto.ts'],
  coverageReporters: ['text', 'text-summary', 'lcov', 'cobertura'],
  coverageDirectory: '<rootDir>/../coverage',
  testPathIgnorePatterns: ['/node_modules/', '\\.int-spec\\.ts$'],
  rootDir: 'src',
  // The SWC coverage plugin instruments the TypeScript before the decorator transform
  // (jsc.experimental.runPluginFirst), so the decorator metadata SWC generates is not reported as uncovered branches.
  transform: {
    '^.+\\.(t|j)s$': ['@swc/jest', { ...swcOptions, swcrc: false, experimental: { customCoverageInstrumentation: { enabled: true } } }]
  },
  testEnvironment: 'node'
}
