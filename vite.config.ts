import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import path from 'node:path';

/**
 * GitHub Pages serves the app from https://<user>.github.io/<repo>/
 * so the base path MUST match the repository name in production.
 * Set VITE_BASE_PATH in the GitHub Actions workflow / .env for CI builds.
 * Locally it defaults to "/" for `npm run dev`.
 */
const BASE_PATH = process.env.VITE_BASE_PATH ?? '/';

// https://vitejs.dev/config/
export default defineConfig({
  base: BASE_PATH,
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      injectRegister: null, // registration is handled manually in src/offline/serviceWorkerRegistration.ts
      includeAssets: [
        'favicon.ico',
        'robots.txt',
        'offline.html',
        'icons/*.png',
      ],
      manifest: false, // manifest.webmanifest is authored manually in /public
      workbox: {
        globPatterns: ['**/*.{js,css,html,ico,png,svg,webp,woff2,mp3}'],
        navigateFallback: 'index.html',
        navigateFallbackDenylist: [/^\/supabase\//, /\/(?:privacy-policy|terms-of-service)\.html(?:\?|$)/],
        // Precache the application shell only. Never intercept private API or
        // signed attachment requests in an origin-wide runtime cache.
        cleanupOutdatedCaches: true,
        skipWaiting: true,
        clientsClaim: true,
        runtimeCaching: [],
        importScripts: ['temple-push.js'],
      },
      devOptions: {
        enabled: false,
      },
    }),
  ],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
      '@app': path.resolve(__dirname, './src/app'),
      '@modules': path.resolve(__dirname, './src/modules'),
      '@shared': path.resolve(__dirname, './src/shared'),
      '@store': path.resolve(__dirname, './src/store'),
      '@i18n': path.resolve(__dirname, './src/i18n'),
      '@offline': path.resolve(__dirname, './src/offline'),
      '@styles': path.resolve(__dirname, './src/styles'),
      '@config': path.resolve(__dirname, './src/config'),
    },
  },
  server: {
    host: '127.0.0.1',
    port: 5173,
    strictPort: false,
  },
  preview: {
    host: '127.0.0.1',
    port: 4173,
  },
  build: {
    outDir: 'dist',
    sourcemap: process.env.VITE_APP_ENV !== 'production',
    // The annual public calendar is separately hashed and precached.
    rollupOptions: { output: { manualChunks(id) {
      const moduleId = id.replace(/\\/g, '/');
      if (moduleId.includes('/src/modules/nirnay/data/')) return 'nirnay-data';
      if (moduleId.includes('/node_modules/@supabase/')) return 'supabase-vendor';
      if (/\/node_modules\/(react|react-dom|scheduler|react-router|react-router-dom)\//.test(moduleId)) return 'react-vendor';
    } } },
    chunkSizeWarningLimit: 900,
  },
});
