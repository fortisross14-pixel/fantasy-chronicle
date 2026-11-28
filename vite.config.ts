import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

/** After the build, write the full file list into the service worker so it can store everything on install. */
function precache(): Plugin {
  return {
    name: 'precache-list',
    apply: 'build',
    closeBundle() {
      const dist = join(process.cwd(), 'dist');
      const walk = (d: string): string[] => readdirSync(d).flatMap((f) => (statSync(join(d, f)).isDirectory() ? walk(join(d, f)) : [join(d, f)]));
      const files = walk(dist).map((f) => relative(dist, f).split('\\').join('/')).filter((f) => f !== 'sw.js' && f !== '404.html' && f !== '_redirects' && !f.endsWith('.map'));
      const sw = join(dist, 'sw.js');
      writeFileSync(sw, `self.__PRECACHE = ${JSON.stringify(files.map((f) => `./${f}`))};\n` + readFileSync(sw, 'utf8'));
    },
  };
}

export default defineConfig(() => {
  const repository = process.env.GITHUB_REPOSITORY?.split('/')[1];
  const base = process.env.GITHUB_ACTIONS === 'true' && repository ? `/${repository}/` : '/';
  return {
    base,
    plugins: [react(), precache()],
    server: { port: 5173 },
    preview: { port: 4173 },
    build: { chunkSizeWarningLimit: 1200 },
  };
});
