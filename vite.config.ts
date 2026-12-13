import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import tailwindcss from '@tailwindcss/vite'
import { fileURLToPath, URL } from 'node:url'

const host = process.env.TAURI_DEV_HOST

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const isGithubPages = mode === 'github-pages'

  return {
    // GitHub Pages 项目站点需要固定子路径；Tauri 与本地开发仍使用根路径。
    base: isGithubPages ? '/lrcruby/' : '/',
    plugins: [vue(), tailwindcss()],
    resolve: {
      alias: {
        '@': fileURLToPath(new URL('./src', import.meta.url)),
      },
    },
    // Tauri expects a fixed port, failing if it is already in use.
    clearScreen: false,
    server: {
      port: 1420,
      strictPort: true,
      host: host || false,
      hmr: host
        ? {
            protocol: 'ws',
            host,
            port: 1421,
          }
        : undefined,
      watch: {
        ignored: ['**/src-tauri/**'],
      },
    },
    envPrefix: ['VITE_', 'TAURI_ENV_*'],
    build: {
      target: isGithubPages
        ? 'es2020'
        : process.env.TAURI_ENV_PLATFORM === 'windows'
          ? 'chrome105'
          : 'safari13',
      minify: !process.env.TAURI_ENV_DEBUG ? 'esbuild' : false,
      sourcemap: !!process.env.TAURI_ENV_DEBUG,
      rollupOptions: {
        output: {
          manualChunks: {
            'vendor-vue': ['vue'],
            'phonetic-pinyin': ['pinyin-pro'],
            'phonetic-jyutping': ['to-jyutping'],
            'icon-set': ['lucide-vue-next'],
          },
        },
      },
    },
  }
})
