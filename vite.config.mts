import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

// Forge serves the bundle from a nested path, so every asset address must be relative.
export default defineConfig({
  base: './',
  plugins: [react()],
  build: { outDir: 'dist/ui', emptyOutDir: true },
  test: { include: ['src/**/*.test.ts', 'src/**/*.test.tsx', 'tests/**/*.test.ts'] },
});
