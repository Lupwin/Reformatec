import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';
import {VitePWA} from 'vite-plugin-pwa';
import {PUBLIC_PRERENDER_ROUTES, buildSitemapXml, injectSeoMeta} from './src/config/seoRoutes';

export default defineConfig(() => {
  return {
    plugins: [
      react(),
      tailwindcss(),
      VitePWA({
        registerType: 'autoUpdate',
        injectRegister: 'auto',
        devOptions: {
          enabled: true,
        },
        includeAssets: [
          'assets/apple-touch-icon.png',
          'assets/icon-192.png',
          'assets/icon-512.png',
          'assets/reformatec-email-logo.png',
          'manifest-admin.webmanifest',
        ],
        manifest: false, // Uses public/manifest.webmanifest / manifest-admin.webmanifest as source of truth
        workbox: {
          globPatterns: ['**/*.{js,css,html,woff2}'],
          globIgnores: ['**/assets/images/**', '**/assets/aistudio/**', '**/src/assets/**'],
          maximumFileSizeToCacheInBytes: 2 * 1024 * 1024,
          navigateFallbackDenylist: [/^\/api\//, /^\/admin/, /^\/aprobar/, /^\/portal/],
          runtimeCaching: [
            {
              urlPattern: /\/assets\/images\/.*\.(?:webp|png|jpg|jpeg)$/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'site-images-cache',
                expiration: { maxEntries: 30, maxAgeSeconds: 60 * 60 * 24 * 30 },
                cacheableResponse: { statuses: [0, 200] },
              },
            },
            {
              urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'google-fonts-cache',
                expiration: { maxEntries: 10, maxAgeSeconds: 60 * 60 * 24 * 365 },
                cacheableResponse: { statuses: [0, 200] },
              },
            },
            {
              urlPattern: /^https:\/\/fonts\.gstatic\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'gstatic-fonts-cache',
                expiration: { maxEntries: 10, maxAgeSeconds: 60 * 60 * 24 * 365 },
                cacheableResponse: { statuses: [0, 200] },
              },
            },
          ],
        },
      }),
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds, strips unreferenced chat screenshots from dist/,
      // and prerenders public SEO meta and sitemap.xml.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(__dirname, 'dist');
          const distAistudio = path.resolve(distDir, 'assets/aistudio');
          if (fs.existsSync(distAistudio)) {
            fs.rmSync(distAistudio, {recursive: true, force: true});
          }
          const srcAssets = path.resolve(__dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
          if (fs.existsSync(distDir)) {
            const sitemap = buildSitemapXml();
            fs.writeFileSync(path.resolve(distDir, 'sitemap.xml'), sitemap, 'utf-8');
          }
          const baseIndexPath = path.resolve(distDir, 'index.html');
          if (fs.existsSync(baseIndexPath)) {
            const baseHtml = fs.readFileSync(baseIndexPath, 'utf-8');
            for (const route of PUBLIC_PRERENDER_ROUTES) {
              const targetDir = path.resolve(distDir, route.replace(/^\//, ''));
              fs.mkdirSync(targetDir, {recursive: true});
              fs.writeFileSync(path.resolve(targetDir, 'index.html'), injectSeoMeta(baseHtml, route), 'utf-8');
            }
          }
        },
      },
    ],
    build: {
      rollupOptions: {
        output: {
          manualChunks(id: string) {
            if (!id.includes('node_modules')) return undefined;
            if (id.includes('/firebase/') || id.includes('/@firebase/')) return 'vendor-firebase';
            if (id.includes('/lucide-react/')) return 'vendor-icons';
            if (id.includes('/jspdf/') || id.includes('/qrcode/') || id.includes('/html2canvas/')) {
              return 'vendor-pdf';
            }
            if (id.includes('/react/') || id.includes('/react-dom/')) return 'vendor-react';
            return undefined;
          },
        },
      },
    },
    // Pre-bundle pre-installed React hook libraries at boot so lazy discovery
    // with HMR disabled cannot split React across mismatched .vite/deps hashes.
    optimizeDeps: {
      include: ['react', 'react-dom', 'react-dom/client', 'lucide-react'],
    },
    resolve: {
      dedupe: ['react', 'react-dom'],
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
