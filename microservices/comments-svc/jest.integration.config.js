// Runs the *.int-spec.ts suites against a real PostgreSQL database.
// Needs DATABASE_URL or the DB_* variables, and the migrations applied (npm run prisma:migrate).
module.exports = {
  setupFilesAfterEnv: ['jest-extended/all'],
  testRegex: '\\.int-spec\\.ts$',
  rootDir: 'src',
  preset: 'ts-jest',
  testEnvironment: 'node',
  maxWorkers: 1
}
