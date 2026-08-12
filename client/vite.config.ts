import { defineConfig, loadEnv } from 'vite';
import react, { reactCompilerPreset } from '@vitejs/plugin-react';
import babel from '@rolldown/plugin-babel';
import { tanstackRouter } from '@tanstack/router-plugin/vite';

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  // Vite only exposes .env to client code via import.meta.env; the config itself needs loadEnv.
  const env = loadEnv(mode, import.meta.dirname, '')

  return {
    plugins: [
      tanstackRouter({
        target: 'react',
        autoCodeSplitting: true
      }),
      react(),
      babel({ presets: [reactCompilerPreset()] }),
    ],
    server: {
      port: 3000,
      // The API pins CORS to CLIENT_URL, so falling back to another port would break auth silently.
      strictPort: true,
      proxy: {
        '/api': {
          target: env.VITE_API ?? 'http://localhost:4000',
          changeOrigin: true
        }
      }
    }
  }
})
