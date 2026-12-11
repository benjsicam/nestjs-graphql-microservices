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
  preset: 'ts-jest',
  testEnvironment: 'node'
}
