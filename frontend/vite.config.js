import path from 'node:path'
import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

const backend = process.env.VITE_BACKEND_URL || 'http://127.0.0.1:8080'

export default defineConfig(({ command }) => {
  if (command === 'serve') {
    return {
      plugins: [vue()],
      base: '/',
      publicDir: 'static',
      server: {
        proxy: {
          '/api': { target: backend },
          '/public/api': { target: backend },
        },
      },
    }
  }

  return {
    plugins: [vue()],
    base: '/',
    publicDir: 'static',
    build: {
      outDir: 'dist',
      emptyOutDir: true,
      rollupOptions: {
        input: {
          index: path.resolve(import.meta.dirname, './public/index.html'),
        },
      },
    },
    experimental: {
      renderBuiltUrl(filename, { hostType }) {
        if (hostType === 'js') return { relative: true }
        if (hostType === 'html') return `{{ .htmlVars.staticURL }}/${filename}`
        return { relative: true }
      },
    },
  }
})
