import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import dts from 'vite-plugin-dts'
import { resolve } from 'path'
import pkg from '../../package.json' with { type: 'json' }

const banner = `/*!${pkg.name} v${pkg.version}${new Date().getFullYear()}年${
  new Date().getMonth() + 1
}月${new Date()}制作*/`

const rootDir = import.meta.dirname

export default defineConfig({
  define: {
    'process.env.NODE_ENV': '"production"'
  },
  plugins: [
    react({ jsxRuntime: 'classic' }),
    dts({
      bundleTypes: true,
      tsconfigPath: resolve(rootDir, 'tsconfig.json'),
      entryRoot: resolve(rootDir, 'src'),
      include: [resolve(rootDir, 'src')],
      exclude: [resolve(rootDir, 'vite.config.ts')]
    })
  ],
  build: {
    outDir: 'lib',
    minify: true,
    sourcemap: true,
    lib: {
      entry: resolve(rootDir, 'src/index.tsx'),
      name: 'SketchRuler',
      fileName: (format) => {
        if (format === 'umd') return 'index.umd.cjs'
        if (format === 'cjs') return 'index.cjs'
        if (format === 'iife') return 'index.iife.js'
        return 'index.js'
      },
      formats: ['es', 'cjs', 'umd', 'iife']
    },
    rollupOptions: {
      external: ['react', 'react-dom'],
      output: {
        exports: 'named',
        banner,
        assetFileNames: (chunkInfo) => {
          if (chunkInfo.name && /\.css$/.test(chunkInfo.name)) return 'index.css'
          return chunkInfo.name ? chunkInfo.name : '[name][extname]'
        },
        globals: {
          react: 'React',
          'react-dom': 'ReactDOM'
        }
      }
    }
  }
})
