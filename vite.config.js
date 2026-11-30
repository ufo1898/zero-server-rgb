import { defineConfig } from 'vite'

export default defineConfig({
  // README of @utexo/rgb-sdk-web: exclude from dep pre-bundling in dev so
  // `new URL('rgb_lib_wasm_bindings_bg.wasm', import.meta.url)` keeps pointing
  // at the package files. Production build emits the .wasm as a hashed asset.
  optimizeDeps: {
    exclude: ['@utexo/rgb-sdk-web', '@utexo/rgb-lib-wasm', '@utexo/rgb-sdk-core'],
  },
  server: { host: '127.0.0.1', port: 5199, strictPort: true },
  preview: { host: '127.0.0.1', port: 5199, strictPort: true },
  // 相对路径：dist 扔到任意子目录（https://x.com/rgb/）都能跑
  base: './',
  build: { target: 'esnext', sourcemap: true },
})