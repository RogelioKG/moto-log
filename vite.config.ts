import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';

// GitHub Pages sub-path: set by the BASE_PATH env var, default /moto-log/ (the repo name).
// e.g. BASE_PATH=/my-repo/ pnpm build; BASE_PATH=/ when deployed at the domain root
function resolveBase(): string {
  const raw = process.env.BASE_PATH ?? '/moto-log/';
  let base = raw.startsWith('/') ? raw : `/${raw}`;
  if (!base.endsWith('/')) base += '/';
  return base;
}

export default defineConfig({
  base: resolveBase(),
  plugins: [
    vue(),
    tailwindcss(),
    VitePWA({
      registerType: 'prompt',
      injectRegister: false,
      includeAssets: ['favicon.svg', 'apple-touch-icon.png'],
      manifest: {
        name: '騎乘油耗',
        short_name: '騎乘油耗',
        description: '騎乘計時與油耗紀錄',
        lang: 'zh-Hant',
        theme_color: '#090d16',
        background_color: '#090d16',
        display: 'standalone',
        start_url: '.',
        scope: '.',
        icons: [
          { src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png' },
          { src: 'maskable-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
        navigateFallback: 'index.html',
        cleanupOutdatedCaches: true,
      },
    }),
  ],
});
