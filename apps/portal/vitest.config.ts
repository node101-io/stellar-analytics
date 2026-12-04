import { defineConfig } from 'vitest/config'

// Kept separate from vite.config.ts: the app config loads the Cloudflare and
// TanStack Start plugins, which tests do not need.
export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    environment: 'node',
    include: ['src/**/*.test.{ts,tsx}'],
    setupFiles: ['src/test/setup.ts'],
  },
})
