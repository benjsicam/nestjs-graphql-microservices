import eslint from '@eslint/js'
import tseslint from 'typescript-eslint'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import vitest from '@vitest/eslint-plugin'
import prettierRecommended from 'eslint-plugin-prettier/recommended'
import globals from 'globals'

export default tseslint.config(
  { ignores: ['dist/**', 'node_modules/**', 'coverage/**', 'src/graphql/generated/**', 'eslint.config.mjs'] },
  eslint.configs.recommended,
  tseslint.configs.recommended,
  reactHooks.configs.flat.recommended,
  prettierRecommended,
  {
    languageOptions: {
      globals: globals.browser,
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname
      }
    },
    plugins: { 'react-refresh': reactRefresh },
    rules: {
      'react-refresh/only-export-components': ['warn', { allowConstantExport: true }],
      'prettier/prettier': [
        'error',
        {
          printWidth: 200,
          semi: false,
          singleQuote: true,
          endOfLine: 'lf',
          trailingComma: 'none'
        }
      ]
    }
  },
  {
    files: ['src/**/*.spec.{ts,tsx}', 'src/testing/**'],
    ...vitest.configs.recommended,
    rules: {
      ...vitest.configs.recommended.rules,
      // Fakes of the gateway take any variables, as it does
      '@typescript-eslint/no-explicit-any': 'off',
      // Specs share assertions as expect* helpers
      'vitest/expect-expect': ['warn', { assertFunctionNames: ['expect', 'expect*'] }]
    }
  },
  {
    files: ['vite.config.ts', 'codegen.ts'],
    languageOptions: { globals: globals.node }
  }
)
