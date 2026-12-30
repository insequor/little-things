import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

const repositoryRoot = fileURLToPath(new URL('.', import.meta.url));
const spikeRoot = resolve(repositoryRoot, 'spikes/audio');
const sharedRedirect = resolve(repositoryRoot, 'spikes/list/auth/redirect.html');
const repositoryName = process.env.GITHUB_REPOSITORY?.split('/')[1];
const siteBase = process.env.GITHUB_ACTIONS === 'true' && repositoryName ? `/${repositoryName}/` : '/';

export default defineConfig(({ command }) => ({
  root: spikeRoot,
  envDir: repositoryRoot,
  base: command === 'serve' ? '/' : `${siteBase}spikes/audio/`,
  define: {
    'import.meta.env.VITE_ENTRA_REDIRECT_URI': JSON.stringify(`${siteBase}auth/redirect.html`),
  },
  plugins: [{
    name: 'serve-shared-auth-redirect',
    configureServer(server) {
      server.middlewares.use('/auth/redirect.html', async (_request, response, next) => {
        try {
          response.setHeader('Content-Type', 'text/html; charset=utf-8');
          response.end(await readFile(sharedRedirect, 'utf8'));
        } catch (error) {
          next(error);
        }
      });
    },
  }],
  build: {
    outDir: resolve(repositoryRoot, 'dist/spikes/audio'),
    emptyOutDir: false,
  },
}));
