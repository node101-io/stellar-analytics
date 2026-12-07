import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('..', import.meta.url))
const pkg = JSON.parse(await readFile(`${root}package.json`, 'utf8')) as {
  version: string
}
const origin = process.env.TRACKER_ORIGIN ?? 'http://localhost:8787'

let integrity: string
try {
  integrity = (
    await readFile(`${root}dist/v/${pkg.version}/sc.js.sri`, 'utf8')
  ).trim()
} catch {
  console.error('No build found. Run: pnpm --filter @n101/tracker build')
  process.exit(1)
}

console.log(
  `<script defer src="${origin}/v/${pkg.version}/sc.js" integrity="${integrity}" crossorigin="anonymous" data-site="YOUR_SITE_KEY"></script>`,
)
