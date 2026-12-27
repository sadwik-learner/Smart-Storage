import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
const proxy = {
  '/api': { target: process.env.VITE_API_TARGET || 'http://127.0.0.1:5000', changeOrigin: true },
}
export default defineConfig({
  plugins: [react()],
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            {
              name: 'charts',
              test: /node_modules[\\/](recharts|d3-|victory-vendor|@reduxjs|immer|react-redux|reselect)/,
            },
            { name: 'motion', test: /node_modules[\\/](motion|framer-motion)/ },
            { name: 'react', test: /node_modules[\\/](react-dom|react-router|scheduler)/ },
          ],
        },
      },
    },
  },
  preview: { proxy, host: 'localhost', port: 4173, strictPort: true },
  server: { proxy, host: 'localhost', port: 5173, strictPort: true },
})
