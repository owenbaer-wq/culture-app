import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'

// Scans public/data and writes public/data/index.json so that new or updated
// content files are picked up automatically, with no code changes.
function dataManifest(): Plugin {
  const dataDir = path.resolve(process.cwd(), 'public/data')
  const write = () => {
    const list = (sub: string) =>
      fs.existsSync(path.join(dataDir, sub))
        ? fs.readdirSync(path.join(dataDir, sub)).filter((f) => f.endsWith('.json')).sort().map((f) => `${sub}/${f}`)
        : []
    const lessons = list('country_lessons')
    const topics = list('topics')
    const readings = list('readings')
    const hash = crypto.createHash('sha1')
    const walk = (d: string) => {
      for (const f of fs.readdirSync(d).sort()) {
        const p = path.join(d, f)
        if (fs.statSync(p).isDirectory()) walk(p)
        else if (f !== 'index.json') hash.update(f).update(fs.readFileSync(p))
      }
    }
    walk(dataDir)
    const manifest = {
      version: hash.digest('hex').slice(0, 10),
      built: new Date().toISOString(),
      countries: 'countries.json',
      cities: 'cities.json',
      timeline: 'timeline.json',
      connections: 'connections.json',
      map_overview: 'maps/countries-110m.json',
      map_detail: 'maps/countries-50m.json',
      lessons,
      topics,
      readings,
    }
    const out = path.join(dataDir, 'index.json')
    const next = JSON.stringify(manifest, null, 1)
    const prev = fs.existsSync(out) ? fs.readFileSync(out, 'utf8') : ''
    if (prev.replace(/"built":[^,]*,/, '') !== next.replace(/"built":[^,]*,/, '')) fs.writeFileSync(out, next)
  }
  return { name: 'data-manifest', buildStart: write, configureServer: () => write() }
}

export default defineConfig({
  base: './',
  build: { chunkSizeWarningLimit: 800 },
  plugins: [
    dataManifest(),
    react(),
    VitePWA({
      registerType: 'prompt',
      injectRegister: false,
      includeAssets: ['icons/*.png', 'icons/*.svg'],
      manifest: {
        name: 'Culture',
        short_name: 'Culture',
        description: 'Your personal general-knowledge app: countries, history, ideas.',
        display: 'standalone',
        orientation: 'portrait',
        start_url: './',
        scope: './',
        theme_color: '#0d0f14',
        background_color: '#0d0f14',
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,png,svg,json,webmanifest}'],
        maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
        cleanupOutdatedCaches: true,
        navigateFallback: 'index.html',
        // Artwork pictures in the readings come from Wikimedia Commons: keep them once seen, for offline use.
        runtimeCaching: [
          {
            urlPattern: /^https:\/\/(upload|thumb)\.wikimedia\.org\//,
            handler: 'CacheFirst',
            options: { cacheName: 'artwork-images', expiration: { maxEntries: 500, maxAgeSeconds: 365 * 86400 }, cacheableResponse: { statuses: [0, 200] } },
          },
        ],
      },
    }),
  ],
})
