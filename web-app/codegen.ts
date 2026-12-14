import type { CodegenConfig } from '@graphql-codegen/cli'

/**
 * Types the operations in src against the gateway's schema, which the gateway's tests keep in api-gateway/schema.graphql.
 * Run `npm run codegen` after changing an operation or the schema; the output is committed, and CI checks it is current.
 */
const config: CodegenConfig = {
  schema: '../api-gateway/schema.graphql',
  documents: ['src/**/*.{ts,tsx}', '!src/graphql/generated/**', '!src/**/*.spec.{ts,tsx}', '!src/testing/**'],
  ignoreNoDocuments: false,
  generates: {
    'src/graphql/generated/': {
      preset: 'client',
      presetConfig: { fragmentMasking: false },
      config: {
        // Operations are sent as strings: no GraphQL parser in the bundle
        documentMode: 'string',
        enumsAsTypes: true,
        useTypeImports: true,
        scalars: {
          DateTime: 'string',
          EmailAddress: 'string',
          UnsignedInt: 'number'
        }
      }
    }
  }
}

export default config
