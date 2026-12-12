// vite.config.js
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

const PYTHON_TARGET = process.env.EVALUX_PYTHON_PROXY_TARGET || 'http://127.0.0.1:8000'
const NODE_TARGET = process.env.EVALUX_NODE_PROXY_TARGET || 'http://127.0.0.1:5000'

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
  ],
  build: {
    target: 'es2020',
    cssCodeSplit: true,
    modulePreload: {
      resolveDependencies(filename, deps, { hostType }) {
        return deps.filter(dep => !dep.includes('vendor-motion') && !dep.includes('vendor-docx') && !dep.includes('EvaluxSplashIntro'));
      }
    },
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules/react/') || id.includes('node_modules/react-dom/')) {
            return 'vendor-react';
          }
          if (id.includes('node_modules/lucide-react/')) {
            return 'vendor-icons';
          }
          if (id.includes('node_modules/docx-preview/') || id.includes('node_modules/jszip/')) {
            return 'vendor-docx';
          }
          if (id.includes('node_modules/framer-motion/')) {
            return 'vendor-motion';
          }
          if (id.includes('node_modules/three/') || id.includes('node_modules/@react-three/')) {
            return 'vendor-three';
          }
        }
      }
    }
  },
  server: {
    port: 5173,
    proxy: {
      '/api/submissions': {
        target: PYTHON_TARGET,
        changeOrigin: true,
        secure: false,
      },
      '/api/node': {
        target: NODE_TARGET,
        changeOrigin: true,
        secure: false,
        rewrite: (path) => path.replace(/^\/api\/node/, '/api')
      },
      '/api': {
        target: PYTHON_TARGET,
        changeOrigin: true,
        secure: false,
      },
      '/uploads': {
        target: PYTHON_TARGET,
        changeOrigin: true,
        secure: false,
      }
    }
  },
  preview: {
    port: 4173,
    proxy: {
      '/api': {
        target: PYTHON_TARGET,
        changeOrigin: true,
        secure: false,
      },
      '/uploads': {
        target: PYTHON_TARGET,
        changeOrigin: true,
        secure: false,
      }
    }
  }
})
