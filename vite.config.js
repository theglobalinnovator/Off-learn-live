import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: [
        'offlearn-icon.svg',
        'offlearn-logo-dark.svg',
        'offlearn-logo-light.svg',
      ],
      manifest: {
        name: 'Offlearn',
        short_name: 'Offlearn',
        description: 'Offline-first study app for engineering students',
        theme_color: '#0E2A47',
        background_color: '#0E2A47',
        display: 'standalone',
        start_url: '/',
        icons: [
          {
            src: '/offlearn-icon.svg',
            sizes: 'any',
            type: 'image/svg+xml',
            purpose: 'any',
          },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,woff,woff2,json}'],
        navigateFallback: '/index.html',
      },
    }),
  ],
})