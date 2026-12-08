/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** 'mock' (default) or 'api' (the ingest service). */
  readonly VITE_DATA_SOURCE?: 'mock' | 'api'
  /** Origin of the ingest service (api mode). Default http://localhost:8787. */
  readonly VITE_API_URL?: string
  /** 'true' shows the "Try the demo" button on the sign-in card. The service must allow it too (DEMO_LOGIN). */
  readonly VITE_DEMO_LOGIN?: string
  /** Statistics refresh interval in ms (api mode). Default 15000. */
  readonly VITE_REFRESH_MS?: string
  /** Origin that serves the tracker, shown in script tags. */
  readonly VITE_TRACKER_ORIGIN?: string
  /** Tracker version shown in script tags. Filled from packages/tracker by vite.config.ts. */
  readonly VITE_TRACKER_VERSION?: string
  /** sha384 integrity of that version. Filled from the tracker build by vite.config.ts. */
  readonly VITE_TRACKER_SRI?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
