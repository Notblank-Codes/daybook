import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  define: {
    __BUILD_DATE__: JSON.stringify(new Date().toISOString().slice(0, 10)),
    __BUILD_TIME__: JSON.stringify(new Date().toISOString()),
  },
  // PowerSync ships its SQLite (WASM) and workers itself; don't pre-bundle it.
  optimizeDeps: { exclude: ['@powersync/web'] },
  worker: { format: 'es' },
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icon-180.png', 'favicon.png', 'push-sw.js'],
      workbox: {
        globPatterns: ['**/*.{js,css,html,wasm,png,svg,webmanifest}', '**/*-latin-*.woff2', '**/*-latin-ext-*.woff2'],
        // Encrypted-SQLite builds (mc-*) are unused; skip them to keep the install small.
        globIgnores: ['**/mc-*'],
        maximumFileSizeToCacheInBytes: 12 * 1024 * 1024,
        navigateFallback: '/index.html',
        // Push reminders: push and notificationclick handlers.
        importScripts: ['push-sw.js'],
      },
      manifest: {
        name: 'Daybook',
        short_name: 'Daybook',
        description: 'To-do, to-buy, plans and journal in one calm place.',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        background_color: '#f6f2ea',
        theme_color: '#f6f2ea',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
        // Long-press the app icon on Android: drag "Quick add" onto the home screen.
        shortcuts: [
          { name: 'Quick add', short_name: 'Add', url: '/?capture=1', icons: [{ src: 'icon-192.png', sizes: '192x192' }] },
          { name: 'Buy list', short_name: 'Buy', url: '/?tab=buy', icons: [{ src: 'icon-192.png', sizes: '192x192' }] },
          { name: 'Journal', short_name: 'Journal', url: '/?tab=journal', icons: [{ src: 'icon-192.png', sizes: '192x192' }] },
        ],
        // Android share sheet: share text or a link into Daybook.
        share_target: {
          action: '/',
          method: 'GET',
          params: { title: 'title', text: 'text', url: 'url' },
        },
      },
    }),
  ],
});
