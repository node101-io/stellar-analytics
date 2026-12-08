import {
  chmodSync,
  existsSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
} from 'node:fs'
import { dirname } from 'node:path'
import { newSecretKeyHex } from './secrets.ts'

/**
 * The key that encrypts TOTP secrets. In production it comes from
 * AUTH_SECRET_KEY (never commit it). For local development a random key is
 * created once and kept next to the database, so restarts keep working.
 */
export function loadSecretKey(opts: {
  fromEnv: string | undefined
  production: boolean
  devFile: string
}): string {
  if (opts.fromEnv) return opts.fromEnv
  if (opts.production)
    throw new Error('Set AUTH_SECRET_KEY (64 hex characters) in production.')
  if (existsSync(opts.devFile)) return readFileSync(opts.devFile, 'utf8').trim()
  mkdirSync(dirname(opts.devFile), { recursive: true })
  const key = newSecretKeyHex()
  writeFileSync(opts.devFile, `${key}\n`)
  chmodSync(opts.devFile, 0o600)
  return key
}
