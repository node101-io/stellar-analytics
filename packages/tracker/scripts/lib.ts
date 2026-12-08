import { createHash } from 'node:crypto'
import { build } from 'esbuild'
import { gzipSync } from 'node:zlib'

/** Hard limit from the brief. */
export const MAX_GZIP_BYTES = 2048

export interface TrackerBundle {
  code: string
  gzipBytes: number
  /** `sha384-<base64>`, ready for the integrity attribute. */
  integrity: string
}

export async function bundleTracker(entry: string): Promise<TrackerBundle> {
  const result = await build({
    entryPoints: [entry],
    bundle: true,
    minify: true,
    format: 'iife',
    target: 'es2018',
    legalComments: 'none',
    write: false,
  })
  const file = result.outputFiles[0]
  if (!file) throw new Error('esbuild produced no output')
  const bytes = Buffer.from(file.contents)
  return {
    code: file.text,
    gzipBytes: gzipSync(bytes, { level: 9 }).length,
    integrity: `sha384-${createHash('sha384').update(bytes).digest('base64')}`,
  }
}
