import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// "preview" mode builds a self-contained copy with hash routing and relative
// asset paths, so it can be opened from any static host or a plain folder.
export default defineConfig(({ mode }) => ({
  plugins: [react()],
  base: mode === 'preview' ? './' : '/',
  define: { __HASH_ROUTER__: JSON.stringify(mode === 'preview') },
  build: { chunkSizeWarningLimit: 2000 },
}))
