/**
 * Whether the /demo page (and its /demo/check and /demo/stats helpers) exist.
 * On a developer machine they are on by default. In production they are off
 * unless someone turns them on on purpose with ENABLE_DEMO=true, which is what a
 * hosted demo does. ENABLE_DEMO=false always wins.
 */
export function demoPageEnabled(
  env: { ENABLE_DEMO?: string | undefined },
  production: boolean,
): boolean {
  if (env.ENABLE_DEMO === 'true') return true
  if (env.ENABLE_DEMO === 'false') return false
  return !production
}
