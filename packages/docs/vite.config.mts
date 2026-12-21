import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { resolve } from 'path'
const pathResolve = (dir: string): string => {
  return resolve(import.meta.dirname, '.', dir)
}
// https://vitejs.dev/config/
export default defineConfig({
  base: './',
  resolve: {
    alias: {
      '@': pathResolve('src')
    }
  },
  plugins: [react()]
})
