/// <reference types="vite/client" />

declare const __RUNTIME_API_BASE_URL__: string;

interface ImportMetaEnv {
  readonly VITE_API_BASE_URL?: string;
  readonly REACT_APP_API_BASE_URL?: string;
  readonly API_BASE_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
