/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** 'mock' (default) or 'api' (phase 2). */
  readonly VITE_DATA_SOURCE?: 'mock' | 'api'
  /** Origin that serves the tracker, shown in script tags. */
  readonly VITE_TRACKER_ORIGIN?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
