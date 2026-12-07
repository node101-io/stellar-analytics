import type { Storage } from './storage.ts'
import { newSalt } from './visitor-key.ts'

/**
 * Today's salt, cached in memory. When the UTC day changes, the new day's salt
 * is created and every older salt is deleted (docs/PRIVACY.md rule 3).
 */
export class SaltService {
  private cached: { day: string; salt: string } | null = null
  private readonly storage: Storage

  constructor(storage: Storage) {
    this.storage = storage
  }

  async saltFor(day: string): Promise<string> {
    if (this.cached?.day === day) return this.cached.salt
    const salt = await this.storage.getOrCreateSalt(day, newSalt)
    await this.storage.pruneSalts(day)
    this.cached = { day, salt }
    return salt
  }
}
