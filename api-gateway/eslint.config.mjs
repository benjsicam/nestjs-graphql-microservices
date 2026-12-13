import eslint from '@eslint/js'
import tseslint from 'typescript-eslint'
import importPlugin from 'eslint-plugin-import'
import vitest from '@vitest/eslint-plugin'
import prettierRecommended from 'eslint-plugin-prettier/recommended'
import globals from 'globals'

export default tseslint.config(
  { ignores: ['dist/**', 'node_modules/**', 'coverage/**', 'eslint.config.mjs', 'vitest.config.mts'] },
  eslint.configs.recommended,
  tseslint.configs.recommended,
  importPlugin.flatConfigs.errors,
  importPlugin.flatConfigs.warnings,
  importPlugin.flatConfigs.typescript,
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
      'import/resolver': {
        node: { extensions: ['.js', '.ts'] }
      }
    },
    rules: {
      '@typescript-eslint/ban-ts-comment': 'off',
      '@typescript-eslint/explicit-function-return-type': 'off',
      '@typescript-eslint/explicit-module-boundary-types': 'off',
      '@typescript-eslint/no-explicit-any': 'off',
      '@typescript-eslint/no-unused-vars': ['error', { args: 'none' }],
      'class-methods-use-this': 'off',
      'import/prefer-default-export': 'off',
      // Specs share assertions as expect* helpers (e.g. expectUnauthorized)
      'vitest/expect-expect': ['warn', { assertFunctionNames: ['expect', 'expect*'] }],
      // The node resolver doesn't read package.json "exports", which is the only way to reach graphql-ws/use/ws.
      // TypeScript still checks the import.
      'import/no-unresolved': ['error', { ignore: ['^graphql-ws/use/'] }],
      'import/extensions': ['error', 'ignorePackages', { js: 'never', jsx: 'never', ts: 'never', tsx: 'never' }],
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
