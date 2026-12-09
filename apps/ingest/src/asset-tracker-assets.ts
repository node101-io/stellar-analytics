import type { Fetcher } from './cf-types.ts'
import type { TrackerAsset, TrackerAssets } from './tracker-assets.ts'

const SEMVER = /^\d+\.\d+\.\d+$/

/**
 * Workers implementation of TrackerAssets: the tracker build
 * (`packages/tracker/dist`) is uploaded as the Worker's static assets and read
 * back through the ASSETS binding. `run_worker_first` keeps every request going
 * through the app, so the asset files are never served bare.
 */
export function bindingTrackerAssets(
  assets: Fetcher,
  version: string,
): TrackerAssets {
  const cache = new Map<string, TrackerAsset>()
  const read = async (path: string): Promise<string | null> => {
    const res = await assets.fetch(`https://assets.invalid${path}`)
    return res.ok ? res.text() : null
  }
  return {
    version,
    async get(v) {
      if (!SEMVER.test(v)) return null
      const hit = cache.get(v)
      if (hit) return hit
      const [code, sri] = await Promise.all([
        read(`/v/${v}/sc.js`),
        read(`/v/${v}/sc.js.sri`),
      ])
      if (code === null || sri === null) return null
      const asset = { code, integrity: sri.trim() }
      cache.set(v, asset)
      return asset
    },
  }
}
