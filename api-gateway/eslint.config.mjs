import eslint from '@eslint/js'
import tseslint from 'typescript-eslint'
import { createNodeResolver, flatConfigs as importX } from 'eslint-plugin-import-x'
import vitest from '@vitest/eslint-plugin'
import prettierRecommended from 'eslint-plugin-prettier/recommended'
import globals from 'globals'

export default tseslint.config(
  { ignores: ['dist/**', 'node_modules/**', 'coverage/**', 'eslint.config.mjs', 'vitest.config.mts'] },
  eslint.configs.recommended,
  tseslint.configs.recommended,
  importX.errors,
  importX.warnings,
  importX.typescript,
  vitest.configs.recommended,
  prettierRecommended,
  {
    languageOptions: {
      globals: globals.node,
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname
      }
    },
    settings: {
      'import-x/resolver-next': [createNodeResolver({ extensions: ['.js', '.ts'] })]
    },
    rules: {
      '@typescript-eslint/ban-ts-comment': 'off',
      '@typescript-eslint/explicit-function-return-type': 'off',
      '@typescript-eslint/explicit-module-boundary-types': 'off',
      '@typescript-eslint/no-explicit-any': 'off',
      '@typescript-eslint/no-unused-vars': ['error', { args: 'none' }],
      'class-methods-use-this': 'off',
      'import-x/prefer-default-export': 'off',
      // Specs share assertions as expect* helpers (e.g. expectUnauthorized)
      'vitest/expect-expect': ['warn', { assertFunctionNames: ['expect', 'expect*'] }],
      'import-x/extensions': ['error', 'ignorePackages', { js: 'never', jsx: 'never', ts: 'never', tsx: 'never' }],
      'prettier/prettier': [
        'error',
        {
          parser: 'typescript',
          printWidth: 200,
          semi: false,
          singleQuote: true,
          endOfLine: 'lf',
          trailingComma: 'none'
        }
      ]
    }
  }
)
