import path from 'path';
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig(({ mode }) => {
    const env = loadEnv(mode, '.', '');
    const workerTarget = env.VITE_WORKER_URL || 'http://127.0.0.1:8787';
    return {
      server: {
        port: 5173,
        host: '0.0.0.0',
        allowedHosts: true,
        proxy: {
          // Proxy all Worker API routes to wrangler dev (port 8787) so both
          // public and admin requests hit the Worker in dev instead of Vite.
          '/cms': workerTarget,
          '/leads': workerTarget,
          '/media': workerTarget,
          '/files': workerTarget,
          '/assistant': workerTarget,
          '/ai-lab': workerTarget,
          '/auth': workerTarget,
          '/client': workerTarget,
          '/admin': workerTarget,
          '/healthz': workerTarget,
        },
      },
      plugins: [react(), tailwindcss()],
      define: {
        'process.env.API_KEY': JSON.stringify(env.GEMINI_API_KEY),
        'process.env.GEMINI_API_KEY': JSON.stringify(env.GEMINI_API_KEY)
      },
      resolve: {
        alias: {
          '@': path.resolve(__dirname, '.'),
        }
      },
      build: {
        rollupOptions: {
          output: {
            manualChunks: (id) => {
              if (id.includes('node_modules/react/') || id.includes('node_modules/react-dom/') || id.includes('node_modules/react-router-dom/')) {
                return 'vendor-react';
              }
              if (id.includes('node_modules/framer-motion/')) {
                return 'vendor-framer';
              }
              if (id.includes('node_modules/firebase/')) {
                return 'vendor-firebase';
              }
            }
          }
        }
      }
    };
});
