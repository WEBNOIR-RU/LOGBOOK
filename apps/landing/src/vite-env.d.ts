/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_BUSINESS_REQUEST_ENDPOINT?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}

