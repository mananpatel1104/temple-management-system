/// <reference types="vite/client" />
/// <reference types="vite-plugin-pwa/client" />

interface ImportMetaEnv {
  readonly VITE_SUPABASE_URL: string;
  readonly VITE_SUPABASE_ANON_KEY: string;
  readonly VITE_APP_NAME: string;
  readonly VITE_APP_ENV: 'development' | 'staging' | 'production';
  readonly VITE_BASE_PATH: string;
  readonly VITE_VERIFIED_RELEASE?: string;
  readonly VITE_AUTH_PREVIEW?: string;
  readonly VITE_CONTENT_PREVIEW?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
