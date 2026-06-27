import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import dts from 'vite-plugin-dts';

export default defineConfig({
  plugins: [react(), dts({ entryRoot: 'src', exclude: ['src/**/*.test.*', '*.config.ts'] })],
  build: {
    lib: {
      entry: {
        index: 'src/index.ts',
        auto: 'src/auto.ts',
      },
      name: 'ReactLens',
      formats: ['es', 'cjs'],
      fileName: (format, entryName) => `${entryName}.${format === 'es' ? 'js' : 'cjs'}`,
    },
    rollupOptions: {
      external: ['react', 'react/jsx-runtime', 'react-dom', 'react-dom/client'],
    },
  },
});
