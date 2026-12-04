import type { Site } from '@n101/schemas'
import { TRACKER_ORIGIN, TRACKER_SRI_MOCK, TRACKER_VERSION } from '#/config'

export interface ScriptTagParts {
  src: string
  integrity: string
  siteKey: string
}

/** Versioned URL, SRI hash and site key. There is no "latest" URL, by design. */
export function scriptTagParts(site: Pick<Site, 'key'>): ScriptTagParts {
  return {
    src: `${TRACKER_ORIGIN}/v/${TRACKER_VERSION}/sc.js`,
    integrity: TRACKER_SRI_MOCK,
    siteKey: site.key,
  }
}

/** The tag as pasted into a page (single line). */
export function scriptTagText(site: Pick<Site, 'key'>): string {
  const p = scriptTagParts(site)
  return `<script defer src="${p.src}" integrity="${p.integrity}" crossorigin="anonymous" data-site="${p.siteKey}"></script>`
}
