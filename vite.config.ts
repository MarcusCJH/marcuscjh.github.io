import { defineConfig } from 'vite';
import { seoHeadPlugin, siteDocumentsPlugin } from './plugins/index.ts';

export default defineConfig({
  plugins: [seoHeadPlugin(), siteDocumentsPlugin()],
  base: '/',
  build: {
    outDir: 'dist',
    assetsDir: 'assets',
    sourcemap: false,
    minify: 'terser',
    terserOptions: {
      compress: {
        drop_console: true,
        drop_debugger: true,
      },
    },
  },
  server: {
    port: 3000,
    open: true,
  },
  preview: {
    port: 4173,
    open: true,
  },
  publicDir: 'public',
  resolve: {
    alias: {
      '@': '/src',
    },
  },
});
