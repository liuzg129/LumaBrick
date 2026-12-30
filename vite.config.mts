import { defineConfig } from 'vite'

// Web 构建和预览共用目录，避免重建时清空其他平台的产物。
export default defineConfig({ build: { outDir: 'dist/web' } })
