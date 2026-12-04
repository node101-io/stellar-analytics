/**
 * Turn what people paste ("https://App.Aquila.Finance/swap?x=1") into the bare
 * hostname we store. Validation itself is `Hostname` in @n101/schemas.
 */
export function cleanDomainInput(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/^[a-z][a-z0-9+.-]*:\/\//, '')
    .replace(/^www\./, '')
    .split(/[/?#]/, 1)[0]!
    .replace(/:\d+$/, '')
    .replace(/\.$/, '')
}
