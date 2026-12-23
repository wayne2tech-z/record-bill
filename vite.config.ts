import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

// GitHub Pages serves the app under /<repo>/; the deploy workflow sets APP_BASE.
const base = process.env.APP_BASE ?? '/';

export default defineConfig({
  base,
  build: {
    rolldownOptions: {
      // Ionic ships each component as its own module (@ionic/core/components/ion-*.js) that only
      // defines a class until someone calls its defineCustomElement(). The package does not say
      // so (no "sideEffects" field), so without this every component (refresher, range, menu,
      // ...) is bundled whether we use it or not. Marking those modules side-effect free lets
      // the ones we never import drop out. Shared Ionic code and global setup are unaffected.
      treeshake: {
        moduleSideEffects: (id: string) => !/[\\/]@ionic[\\/]core[\\/]components[\\/]ion-[a-z-]+\.js$/.test(id),
      },
      output: {
        // Vendor code rarely changes; keeping it in its own files means app updates
        // only re-download our own chunk on the phone.
        codeSplitting: {
          groups: [
            { name: 'vendor-ionic', test: /node_modules[\\/](@ionic|ionicons|@stencil|@lit)[\\/]/ },
            { name: 'vendor-react', test: /node_modules[\\/](react|react-dom|react-router|react-router-dom|scheduler)[\\/]/ },
          ],
        },
      },
    },
    // Ionic React registers every component, so its chunk is ~1.3 MB minified (~275 kB gzip)
    // whatever we use. It is downloaded once and then served from the service worker cache,
    // so the default 500 kB hint doesn't apply to it. Our own chunk stays small.
    chunkSizeWarningLimit: 1400,
  },
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      injectRegister: 'auto',
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,woff2,webmanifest}'],
        navigateFallback: 'index.html',
        // Launch screens are fetched by iOS once, when the app is added to the home screen.
        globIgnores: ['splash/**'],
      },
      manifest: {
        name: '记一笔',
        short_name: '记一笔',
        description: '个人记账，数据只保存在你的手机上',
        lang: 'zh-CN',
        display: 'standalone',
        orientation: 'portrait',
        start_url: '.',
        scope: '.',
        background_color: '#f2f4f7',
        theme_color: '#f2f4f7',
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
    }),
  ],
});
