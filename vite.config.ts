import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'PRUMO_')
  const read = (name: string) => (process.env[name] ?? env[name] ?? '').trim()
  const meta = read('PRUMO_META_PIXEL_ID')
  const google = read('PRUMO_GTAG_ID').toUpperCase()
  if (meta && !/^\d{5,25}$/.test(meta)) throw new Error('PRUMO_META_PIXEL_ID inválido')
  if (google && !/^(G|GT|AW|DC|GTM|UA)-[A-Z0-9-]{3,30}$/.test(google)) throw new Error('PRUMO_GTAG_ID inválido')
  return {
    plugins: [react(), {
      name: 'prumo-tracking-config',
      apply: 'build',
      generateBundle() {
        this.emitFile({
          type: 'asset',
          fileName: 'tracking-config.json',
          source: JSON.stringify({ metaPixelId: meta, gtagId: google })
        })
      }
    }],
    define: {
      __PRUMO_DEV_DEMO__: JSON.stringify(mode==='development' && process.env.PRUMO_DEV_DEMO==='true')
    },
    server: {
      fs: {
        deny: [
          '.env', '.env.*', '*.{crt,pem,key,jks,keystore,p12}', '**/.git/**',
          '**/*-firebase-adminsdk-*.json', '**/config/ai.local.json', '**/.tools/**'
        ]
      },
      proxy: process.env.PRUMO_DEV_TARGET ? {
        '/__prumo': { target: process.env.PRUMO_DEV_TARGET, changeOrigin: true }
      } : undefined
    },
    build: { outDir: 'dist/web' }
  }
})
