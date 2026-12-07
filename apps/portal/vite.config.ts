import { readFileSync } from 'node:fs'
import { defineConfig } from 'vite'
import { devtools } from '@tanstack/devtools-vite'

import { tanstackStart } from '@tanstack/react-start/plugin/vite'

import viteReact from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { cloudflare } from '@cloudflare/vite-plugin'

/**
 * The tracker's version and SRI hash, from `pnpm --filter @n101/tracker build`.
 * The script tag shown in the portal then carries the real hash. Without a
 * build (mock mode) the config falls back to a placeholder.
 */
function trackerBuild(): { version: string; sri: string } | null {
  try {
    const pkg = JSON.parse(
      readFileSync(
        new URL('../../packages/tracker/package.json', import.meta.url),
        'utf8',
      ),
    ) as { version: string }
    const sri = readFileSync(
      new URL(
        `../../packages/tracker/dist/v/${pkg.version}/sc.js.sri`,
        import.meta.url,
      ),
      'utf8',
    ).trim()
    return { version: pkg.version, sri }
  } catch {
    return null
  }
}
const tracker = trackerBuild()

const config = defineConfig({
  resolve: { tsconfigPaths: true },
  define: tracker
    ? {
        'import.meta.env.VITE_TRACKER_VERSION': JSON.stringify(tracker.version),
        'import.meta.env.VITE_TRACKER_SRI': JSON.stringify(tracker.sri),
      }
    : {},
  plugins: [
    devtools(),
    cloudflare({ viteEnvironment: { name: 'ssr' } }),
    tailwindcss(),
    tanstackStart(),
    viteReact(),
  ],
})

export default config
