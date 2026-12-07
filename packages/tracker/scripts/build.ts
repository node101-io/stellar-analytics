import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { MAX_GZIP_BYTES, bundleTracker } from './lib.ts'

const root = fileURLToPath(new URL('..', import.meta.url))
const pkg = JSON.parse(await readFile(`${root}package.json`, 'utf8')) as {
  version: string
}

const bundle = await bundleTracker(`${root}src/sc.ts`)
if (bundle.gzipBytes > MAX_GZIP_BYTES) {
  console.error(
    `Tracker is ${bundle.gzipBytes} bytes gzipped, limit is ${MAX_GZIP_BYTES}.`,
  )
  process.exit(1)
}

// One folder per release. There is no "latest" URL, by design.
const dir = `${root}dist/v/${pkg.version}`
await mkdir(dir, { recursive: true })
await writeFile(`${dir}/sc.js`, bundle.code)
await writeFile(`${dir}/sc.js.sri`, `${bundle.integrity}\n`)

console.log(`dist/v/${pkg.version}/sc.js`)
console.log(
  `  size       ${bundle.code.length} bytes, ${bundle.gzipBytes} gzipped (limit ${MAX_GZIP_BYTES})`,
)
console.log(`  integrity  ${bundle.integrity}`)
