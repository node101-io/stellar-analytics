//  @ts-check

import { tanstackConfig } from '@tanstack/eslint-config'

const nodeOnly = {
  group: ['node:*', 'fs', 'fs/*', 'path', 'child_process', 'os'],
  message: 'Node-only API. Portal code must run on Cloudflare Workers.',
}

export default [
  ...tanstackConfig,
  {
    rules: {
      'import/no-cycle': 'off',
      'import/order': 'off',
      'sort-imports': 'off',
      '@typescript-eslint/array-type': 'off',
      '@typescript-eslint/require-await': 'off',
      'pnpm/json-enforce-catalog': 'off',
    },
  },
  {
    // Portal code must stay deployable to Cloudflare Workers: no Node built-ins.
    files: ['src/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': ['error', { patterns: [nodeOnly] }],
    },
  },
  {
    // Components and routes get data through hooks, never from mock data.
    files: ['src/components/**/*.{ts,tsx}', 'src/routes/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            nodeOnly,
            {
              group: ['**/data/mock/**', '#/data/mock/**'],
              message:
                'Do not import mock data in components. Use the hooks in #/data/queries.',
            },
          ],
        },
      ],
    },
  },
  {
    ignores: [
      'eslint.config.js',
      'prettier.config.js',
      'src/routeTree.gen.ts',
      'dist/**',
      '.output/**',
    ],
  },
]
