import { defineConfig } from 'vite';
import fs from 'fs';
import path from 'path';

const root = fs.realpathSync(process.cwd());

export default defineConfig({
  root,
  server: {
    port: 5176,
    open: false,
    host: true
  },
  build: {
    rollupOptions: {
      input: {
        main: path.resolve(root, 'index.html'),
        resources: path.resolve(root, 'resources.html')
      }
    }
  }
});
