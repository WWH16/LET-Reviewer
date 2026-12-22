import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { execSync } from 'node:child_process';

/** Which deploy this is, shown in Settings, Data: Vercel's commit, else the local checkout's, else "dev". */
function appVersion(): string {
  const vercel = process.env.VERCEL_GIT_COMMIT_SHA;
  if (vercel) return vercel.slice(0, 7);
  try {
    return execSync('git rev-parse --short HEAD', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim();
  } catch {
    return 'dev';
  }
}

export default defineConfig({
  define: {
    __APP_VERSION__: JSON.stringify(appVersion()),
    __BUILT_AT__: JSON.stringify(new Date().toISOString()),
  },
  plugins: [
    react(),
    VitePWA({
      // 'prompt': a new version installs and waits; UpdateNotice offers it, and Update swaps it in.
      // It never swaps by itself, so an update never lands in the middle of a mock exam.
      registerType: 'prompt',
      includeAssets: ['icon-180.png', 'favicon.ico', 'favicon.svg'],
      manifest: {
        name: 'LET Prep',
        short_name: 'LET Prep',
        description: 'Offline practice for the Licensure Examination for Teachers',
        display: 'standalone',
        start_url: '.',
        background_color: '#f6f3ed',
        theme_color: '#fffdfa',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      // Of the font files, the offline cache takes the latin ones, all that English and Filipino need, and
      // Bricolage's latin-ext, which holds the peso sign. DM Sans has no peso sign in any file.
      workbox: {
        globPatterns: ['**/*.{js,css,html,woff2,png,svg}'],
        globIgnores: ['**/dm-sans-latin-ext-*.woff2', '**/*-{vietnamese,cyrillic,cyrillic-ext,greek}-*.woff2'],
      },
    }),
  ],
});
