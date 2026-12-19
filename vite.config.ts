import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { trimLayeredRules, usedTokens } from './build/trim-css';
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

/** Build only: trims Kumo's layered stylesheet to the classes the bundle uses (build/trim-css.ts). */
function trimKumoCss(): Plugin {
  return {
    name: 'trim-kumo-css',
    apply: 'build',
    enforce: 'post',
    generateBundle(_, bundle) {
      const files = Object.values(bundle);
      const used = usedTokens(files.flatMap((f) => (f.type === 'chunk' ? [f.code] : f.fileName.endsWith('.html') ? [String(f.source)] : [])));
      for (const f of files) if (f.type === 'asset' && f.fileName.endsWith('.css')) f.source = trimLayeredRules(String(f.source), used);
    },
  };
}

export default defineConfig({
  define: {
    __APP_VERSION__: JSON.stringify(appVersion()),
    __BUILT_AT__: JSON.stringify(new Date().toISOString()),
  },
  plugins: [
    react(),
    trimKumoCss(),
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
      // Only the latin font files go in the offline cache: English and Filipino need no others.
      workbox: { globPatterns: ['**/*.{js,css,html,woff2,png,svg}'], globIgnores: ['**/*-{latin-ext,vietnamese,cyrillic,cyrillic-ext,greek}-*.woff2'] },
    }),
  ],
});
