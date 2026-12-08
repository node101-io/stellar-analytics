/** A failed call, with the message the service gave (or a plain one). */
export class ApiError extends Error {
  readonly status: number
  constructor(message: string, status: number) {
    super(message)
    this.name = 'ApiError'
    this.status = status
  }
}

export interface HttpOptions {
  /** Origin of the ingest service, e.g. http://localhost:8787 */
  baseUrl: string
  /** Called when a data request is refused because the session ended. */
  onUnauthorized?: () => void
  /** Injected in tests. */
  fetch?: typeof fetch
}

/**
 * The portal talks to the service with the session cookie (`credentials:
 * 'include'`); no token is kept in the page's JavaScript.
 */
export function createHttp(opts: HttpOptions) {
  const baseUrl = opts.baseUrl.replace(/\/+$/, '')
  const fetchImpl: typeof fetch = opts.fetch ?? ((...args) => fetch(...args))

  async function call(path: string, init?: RequestInit): Promise<Response> {
    let res: Response
    try {
      res = await fetchImpl(`${baseUrl}/api${path}`, {
        ...init,
        credentials: 'include',
        headers: init?.body ? { 'content-type': 'application/json' } : {},
      })
    } catch {
      throw new ApiError(
        `The analytics service is not reachable at ${baseUrl}.`,
        0,
      )
    }
    if (res.ok) return res
    let message = `The analytics service answered ${res.status}.`
    try {
      const body = (await res.json()) as { error?: unknown }
      if (typeof body.error === 'string') message = body.error
    } catch {
      // keep the plain message
    }
    // A wrong password is a 401 too; only a data request means "signed out".
    if (res.status === 401 && !path.startsWith('/auth/'))
      opts.onUnauthorized?.()
    throw new ApiError(message, res.status)
  }

  const json = (body: unknown): RequestInit => ({ body: JSON.stringify(body) })

  return {
    baseUrl,
    call,
    get: (path: string) => call(path),
    post: (path: string, body?: unknown) =>
      call(path, { method: 'POST', ...(body === undefined ? {} : json(body)) }),
    patch: (path: string, body: unknown) =>
      call(path, { method: 'PATCH', ...json(body) }),
    del: (path: string, body?: unknown) =>
      call(path, {
        method: 'DELETE',
        ...(body === undefined ? {} : json(body)),
      }),
  }
}

export type Http = ReturnType<typeof createHttp>
