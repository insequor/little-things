import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

const repositoryRoot = fileURLToPath(new URL('.', import.meta.url));
const spikeRoot = resolve(repositoryRoot, 'spikes/activities');
const repositoryName = process.env.GITHUB_REPOSITORY?.split('/')[1];
const siteBase = process.env.GITHUB_ACTIONS === 'true' && repositoryName ? `/${repositoryName}/` : '/';

export default defineConfig({
  root: spikeRoot,
  base: `${siteBase}spikes/activities/`,
  build: {
    outDir: resolve(repositoryRoot, 'dist/spikes/activities'),
    emptyOutDir: false,
  },
});
