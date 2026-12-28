import { execSync } from 'node:child_process';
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
      const files = walk(dist).map((f) => relative(dist, f).split('\\').join('/')).filter((f) => f !== 'sw.js' && f !== 'version.json' && f !== '404.html' && f !== '_redirects' && !f.endsWith('.map'));
      const sw = join(dist, 'sw.js');
      writeFileSync(sw, `self.__PRECACHE = ${JSON.stringify(files.map((f) => `./${f}`))};\n` + readFileSync(sw, 'utf8'));
    },
  };
}

/** The number goes up by itself: the run number of the publishing job, or the count of commits elsewhere. */
function version(): string { if (process.env.GITHUB_RUN_NUMBER) return `2.${process.env.GITHUB_RUN_NUMBER}`; try { return `2.0.${execSync('git rev-list --count HEAD').toString().trim()}`; } catch { return '2.0'; } }
function versionFile(v: string): Plugin { return { name: 'version-file', apply: 'build', generateBundle() { this.emitFile({ type: 'asset', fileName: 'version.json', source: JSON.stringify({ version: v }) }); } }; }

export default defineConfig(() => {
  const v = version(), built = new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
  const repository = process.env.GITHUB_REPOSITORY?.split('/')[1];
  const base = process.env.GITHUB_ACTIONS === 'true' && repository ? `/${repository}/` : '/';
  return {
    base,
    plugins: [react(), versionFile(v), precache()],
    define: { __VERSION__: JSON.stringify(v), __BUILT__: JSON.stringify(built) },
    server: { port: 5173 },
    preview: { port: 4173 },
    build: { chunkSizeWarningLimit: 1800 },
  };
});
