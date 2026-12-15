import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import metadata from './package.json' with { type: 'json' }
export default defineConfig({
  base: './',
  plugins: [vue()],
  define: { __APP_VERSION__: JSON.stringify(metadata.version) },
})
