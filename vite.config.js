import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

// base 用相对路径：部署在 /learn/ 等任意子路径下都能打开；hash 路由，API 相对路径。
export default defineConfig({
  base: './',
  plugins: [vue()],
  server: {
    port: 5179,
    proxy: { '/api': 'http://127.0.0.1:8109' },
  },
})
