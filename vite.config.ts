import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  base: process.env.BOCADO_BASE ?? '/',
  plugins: [
    react(),
    VitePWA({
      registerType: 'prompt',
      injectRegister: false,
      includeAssets: ['icon-180.png'],
      manifest: {
        name: 'Bocado · Mi diario de restaurantes',
        short_name: 'Bocado',
        description: 'Tu diario de restaurantes, incluso sin conexión.',
        lang: 'es',
        id: './',
        start_url: './',
        scope: './',
        display: 'standalone',
        background_color: '#f8f4ed',
        theme_color: '#f8f4ed',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,png,jpg,webp,woff,woff2,webmanifest}'],
        cleanupOutdatedCaches: true,
        clientsClaim: true,
        navigateFallback: 'index.html',
      },
    }),
  ],
})
