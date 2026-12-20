import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

function stripMainPwaTags(html: string): string {
  return html
    .replace(/<link\s+rel="manifest"\s+href="\.\/manifest\.webmanifest"[^>]*>/gi, '')
    .replace(/<script\s+id="vite-plugin-pwa:register-sw"[^>]*><\/script>/gi, '');
}

function isolateAdminHtmlPlugin(): import('vite').Plugin {
  return {
    name: 'isolate-admin-html-pwa',
    enforce: 'post',
    transformIndexHtml: {
      order: 'post',
      handler(html, ctx) {
        if (ctx.filename.endsWith('admin.html')) {
          return stripMainPwaTags(html);
        }
        return html;
      },
    },
    closeBundle() {
      const distAdminPath = path.resolve(__dirname, 'dist', 'admin.html');
      if (fs.existsSync(distAdminPath)) {
        const raw = fs.readFileSync(distAdminPath, 'utf-8');
        const cleaned = stripMainPwaTags(raw);
        if (cleaned !== raw) {
          fs.writeFileSync(distAdminPath, cleaned, 'utf-8');
        }
      }
    },
  };
}

export default defineConfig(() => {
  return {
    base: './',
    plugins: [
      react(),
      tailwindcss(),
      VitePWA({
        registerType: 'autoUpdate',
        injectRegister: null,
        includeAssets: ['icon.svg', 'apple-touch-icon.png', 'pwa-192x192.png', 'pwa-512x512.png', 'blacklist.json'],
        manifest: {
          id: './',
          name: 'AbuHamad GRFX - Pro Chak Calculator',
          short_name: 'GRFX Calc',
          description: 'Professional Urdu Chak & Timber Calculator with automated billing, rate calculations and offline support.',
          theme_color: '#0f3d2e',
          background_color: '#051a12',
          display: 'standalone',
          orientation: 'portrait-primary',
          start_url: './',
          scope: './',
          categories: ['productivity', 'business', 'utilities'],
          icons: [
            {
              src: './pwa-192x192.png',
              sizes: '192x192',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: './pwa-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: './pwa-maskable-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable',
            },
          ],
        },
        workbox: {
          skipWaiting: true,
          clientsClaim: true,
          cleanupOutdatedCaches: true,
          maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
          globPatterns: ['**/*.{js,css,html,ico,png,svg,woff,woff2}'],
          globIgnores: [
            '**/admin.html',
            '**/admin-sw.js',
            '**/admin-manifest.webmanifest',
            '**/admin-icon.svg',
            '**/admin-pwa-*.png',
            '**/firebase-applet-config.json',
            '**/assets/aistudio/**',
            '**/ota/**',
            '**/ota-config.json',
          ],
          navigateFallbackDenylist: [
            /\/blacklist\.json/,
            /\/admin-blacklist\.html/,
            /\/admin(\.html)?(\?.*)?$/i,
            /\/admin\//i,
            /\/admin-manifest\.webmanifest/,
            /\/admin-sw\.js/,
            /\/firebase-applet-config\.json/,
          ],
          runtimeCaching: [
            {
              urlPattern: /\/blacklist\.json/i,
              handler: 'NetworkFirst',
              options: {
                cacheName: 'remote-blacklist-cache',
                expiration: {
                  maxEntries: 2,
                  maxAgeSeconds: 60 * 5,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'google-fonts-cache',
                expiration: {
                  maxEntries: 10,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: /^https:\/\/fonts\.gstatic\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'gstatic-fonts-cache',
                expiration: {
                  maxEntries: 10,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
          ],
        },
        devOptions: {
          enabled: process.env.DISABLE_HMR !== 'true',
          type: 'module',
        },
      }),
      isolateAdminHtmlPlugin(),
    ],
    build: {
      rollupOptions: {
        input: {
          main: path.resolve(__dirname, 'index.html'),
          admin: path.resolve(__dirname, 'admin.html'),
        },
      },
    },
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
