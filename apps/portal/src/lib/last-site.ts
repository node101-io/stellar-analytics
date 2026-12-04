const KEY = 'n101.lastSite'

/** The site the user looked at last, so "Custom events" and "Settings" know where to go. */
export function getLastSiteId(): string | null {
  try {
    return window.localStorage.getItem(KEY)
  } catch {
    return null
  }
}

export function setLastSiteId(id: string): void {
  try {
    window.localStorage.setItem(KEY, id)
  } catch {
    // storage blocked: nothing to remember
  }
}
