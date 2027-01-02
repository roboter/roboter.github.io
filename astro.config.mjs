import { defineConfig } from 'astro/config';

import sitemap from '@astrojs/sitemap';
import robotsTxt from 'astro-robots-txt';
import { VitePWA } from 'vite-plugin-pwa';
import { manifest } from './src/utils/manifest';
import react from '@astrojs/react';
import mdx from '@astrojs/mdx';
import fs from 'node:fs';
import { isThinVideo } from './src/utils/contentQuality.mjs';

// Pages that must never appear in the sitemap (redirects, thin auto-generated pages, launchers).
const youtubeVideos = JSON.parse(fs.readFileSync(new URL('./src/config/youtube.json', import.meta.url), 'utf8'));
const thinVideoPaths = new Set(
  (Array.isArray(youtubeVideos) ? youtubeVideos : []).filter(isThinVideo).map((v) => `/videos/${v.videoId}/`)
);
const SITEMAP_EXCLUDE = ['/pulse/', '/circuitflow/', '/circuitflow/app/', '/404/'];

function includeInSitemap(page) {
  const path = new URL(page).pathname.replace(/\/?$/, '/');
  if (SITEMAP_EXCLUDE.includes(path)) return false;
  if (thinVideoPaths.has(path)) return false;
  return true;
}

const isBuild = process.argv.includes('build') || process.env.NODE_ENV === 'production';

// https://astro.build/config
export default defineConfig({
  site: 'https://begemotik.ee',
  redirects: {
    '/pulse': '/software/pulse',
    '/circuitflow': '/software/circuitflow',
  },
  image: {
    remotePatterns: [
      {
        protocol: 'https',
      },
    ],
  },
  markdown: {
    drafts: true,
    shikiConfig: {
      theme: 'material-theme-palenight',
      wrap: false,
    },
  },
  integrations: [sitemap({ filter: includeInSitemap }), robotsTxt(), react(), mdx()],
  vite: {
    server: {
      watch: {
        ignored: ['**/dist/**', '**/.astro/**'],
      },
    },
    ...(isBuild ? { cacheDir: 'node_modules/.vite-build' } : {}),
    plugins: [
      VitePWA({
        registerType: 'autoUpdate',
        manifest,
        workbox: {
          globDirectory: 'dist',
          globPatterns: ['**/*.{js,css,woff,woff2,ico}', 'images/thumbs/**/*.webp'],
          navigateFallback: null,
          maximumFileSizeToCacheInBytes: 1024 * 1024 * 3,
          runtimeCaching: [
            {
              urlPattern: /\/images\/.*\.(?:png|jpg|jpeg|webp|svg|gif)$/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'site-images-cache',
                expiration: {
                  maxEntries: 80,
                  maxAgeSeconds: 60 * 60 * 24 * 30,
                },
              },
            },
          ],
        },
      }),
    ],
  },
});
