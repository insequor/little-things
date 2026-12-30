import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

const repositoryRoot = fileURLToPath(new URL('.', import.meta.url));
const appRoot = resolve(repositoryRoot, 'app');
const sharedRedirect = resolve(repositoryRoot, 'spikes/list/auth/redirect.html');
const repositoryName = process.env.GITHUB_REPOSITORY?.split('/')[1];
const siteBase = process.env.GITHUB_ACTIONS === 'true' && repositoryName ? `/${repositoryName}/` : '/';

export default defineConfig(({ command }) => ({
  root: appRoot,
  envDir: repositoryRoot,
  base: command === 'serve' ? '/' : siteBase,
  define: {
    'import.meta.env.VITE_ENTRA_REDIRECT_URI': JSON.stringify(
      command === 'serve' ? 'http://localhost:5173/auth/redirect.html' : `${siteBase}auth/redirect.html`,
    ),
  },
  plugins: [{
    name: 'serve-shared-auth-redirect',
    configureServer(server) {
      server.middlewares.use('/auth/redirect.html', async (_request, response, next) => {
        try {
          response.setHeader('Content-Type', 'text/html; charset=utf-8');
          const html = await readFile(sharedRedirect, 'utf8');
          response.end(await server.transformIndexHtml('/auth/redirect.html', html));
        } catch (error) {
          next(error);
        }
      });
    },
  }],
  server: {
    host: 'localhost',
    port: 5173,
    strictPort: true,
  },
  build: {
    outDir: resolve(repositoryRoot, 'dist'),
    emptyOutDir: true,
    rollupOptions: {
      input: {
        main: resolve(appRoot, 'index.html'),
        settings: resolve(appRoot, 'settings.html'),
        list: resolve(appRoot, 'list.html'),
        entry: resolve(appRoot, 'entry.html'),
      },
    },
  },
}));
