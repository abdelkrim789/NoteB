import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
// `preview` builds the whole shop into static files that keep their data in the visitor's browser.
export default defineConfig(({ mode }) => ({
  plugins: [react(), mode === 'preview' && { name: 'preview-meta', transformIndexHtml: (h: string) => h.replace('</title>', '</title>\n<meta name="claude:search" content="Online shop with a 3D studio for custom notebooks, planners and vision boards, gift boxes, checkout for Algeria, and a back office">') }],
  base: mode === 'preview' ? './' : '/',
  define: { __PREVIEW__: JSON.stringify(mode === 'preview') },
  server: { port: 5173, proxy: { '/api': 'http://localhost:4000', '/uploads': 'http://localhost:4000' } },
  build: { chunkSizeWarningLimit: 1200, assetsInlineLimit: 0 },
}))
