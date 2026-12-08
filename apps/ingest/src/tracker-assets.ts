import { readFile } from 'node:fs/promises'

export interface TrackerAsset {
  code: string
  /** `sha384-...` */
  integrity: string
}

/** Where the built tracker comes from. Versioned only: there is no "latest". */
export interface TrackerAssets {
  /** The version the portal and the demo page point at. */
  readonly version: string
  get: (version: string) => Promise<TrackerAsset | null>
}

const SEMVER = /^\d+\.\d+\.\d+$/

/** Reads `<dir>/v/<version>/sc.js` and `sc.js.sri` written by the tracker build. */
export function fileTrackerAssets(dir: string, version: string): TrackerAssets {
  const cache = new Map<string, TrackerAsset>()
  return {
    version,
    async get(v) {
      // The version becomes part of a file path: allow only plain semver.
      if (!SEMVER.test(v)) return null
      const hit = cache.get(v)
      if (hit) return hit
      try {
        const code = await readFile(`${dir}/v/${v}/sc.js`, 'utf8')
        const integrity = (
          await readFile(`${dir}/v/${v}/sc.js.sri`, 'utf8')
        ).trim()
        const asset = { code, integrity }
        cache.set(v, asset)
        return asset
      } catch {
        return null
      }
    },
  }
}
