import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig, normalizePath } from 'vite';
import react from '@vitejs/plugin-react';

const workerEntry = fileURLToPath(
  new URL('../chunks/search-worker-entry.js', import.meta.resolve('cubing/search')),
);
const workerUrl = '\0cubing-search-worker-url';

export default defineConfig({
  plugins: [
    react(),
    {
      name: 'cubing-search-worker',
      enforce: 'pre',
      resolveId(id, importer) {
        if (
          id === './search-worker-entry.js' &&
          importer &&
          resolve(dirname(importer), id) === workerEntry
        ) {
          return workerUrl;
        }
      },
      load(id) {
        if (id === workerUrl) {
          // The cubing.js workaround expects a URL to import inside a module worker.
          return `export { default as WORKER_ENTRY_FILE_URL } from ${JSON.stringify(`${normalizePath(workerEntry)}?worker&url`)};`;
        }
      },
    },
  ],
  optimizeDeps: { exclude: ['cubing/search'] },
  worker: { format: 'es' },
  server: { proxy: { '/api': 'http://127.0.0.1:3000', '/healthz': 'http://127.0.0.1:3000' } },
});
