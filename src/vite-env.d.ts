/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_DUMMYJSON_URL?: string;
  readonly VITE_JSONPLACEHOLDER_URL?: string;
  readonly VITE_ACCESS_TOKEN_MINS?: string;
  readonly VITE_SESSION_REFRESH_DAYS?: string;
  readonly VITE_REMEMBER_ME_REFRESH_DAYS?: string;
  readonly VITE_NOTIFICATION_POLL_MS?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
