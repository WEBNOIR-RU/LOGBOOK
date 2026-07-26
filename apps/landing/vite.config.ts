import path from 'node:path'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  const contactApiTarget = env.CONTACT_API_TARGET ?? 'http://127.0.0.1:8787'

  return {
    plugins: [react(), tailwindcss()],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, './src'),
      },
    },
    build: {
      target: 'es2020',
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (id.includes('node_modules/react-dom') || id.includes('node_modules/react/')) {
              return 'react-vendor'
            }
            if (id.includes('node_modules/gsap')) {
              return 'gsap'
            }
            if (id.includes('node_modules/lucide-react')) {
              return 'icons'
            }
          },
        },
      },
    },
    server: {
      host: '127.0.0.1',
      port: 5175,
      strictPort: false,
      open: true,
      watch: {
        ignored: ['**/public/media/**'],
      },
      proxy: {
        '/api/business-request': {
          target: contactApiTarget,
          changeOrigin: true,
        },
        '/api/plans': {
          target: contactApiTarget,
          changeOrigin: true,
        },
      },
    },
    preview: {
      host: '127.0.0.1',
      port: 4173,
      proxy: {
        '/api/business-request': {
          target: contactApiTarget,
          changeOrigin: true,
        },
        '/api/plans': {
          target: contactApiTarget,
          changeOrigin: true,
        },
      },
    },
  }
})
