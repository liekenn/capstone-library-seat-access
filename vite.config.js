import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// GitHub Pages serves a project site from /<repository-name>/.
// Override with VITE_BASE (for example VITE_BASE=./ for a relative build).
const base = process.env.VITE_BASE ?? '/capstone-library-seat-access/';

export default defineConfig({
  base,
  plugins: [react()],
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./tests/setup.js'],
    include: ['tests/**/*.test.{js,jsx}'],
  },
});
