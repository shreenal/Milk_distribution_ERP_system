import { defineConfig } from 'vitest/config';
import path from 'node:path';
import electron from 'vite-plugin-electron/simple';
import react from '@vitejs/plugin-react';
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  clearScreen: false,
  plugins: [
    react(),
    tailwindcss(),
    electron({
      main: {
        entry: 'electron/main.ts',
      },
      preload: {
        // Use a simpler relative path layout here to avoid compiler path locks
        input: 'electron/preload.ts',
      },
      // REMOVED the empty renderer block completely.
      // This stops the extra compiler thread and cuts out the double loops.
    }),
  ],
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: './src/test/setup.ts',
    include: ['src/**/*.{test,spec}.{ts,tsx}'],
    clearMocks: true,
    restoreMocks: true,
    fileParallelism: false,
  },
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  // optimizeDeps: {
  //   // Keeps startup fast even when you start importing these massive packages later
  //   include: [
  //     'react',
  //     'react-dom',
  //     'react-router-dom',
  //     'ag-grid-community',
  //     'ag-grid-react',
  //     '@base-ui/react'
  //   ],
  // },
});
