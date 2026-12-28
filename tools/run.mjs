// Bundles one of the small tools here and runs it in Node: node tools/run.mjs balance 4 0.7
import { build } from 'esbuild';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const [, , name, ...rest] = process.argv, dir = mkdtempSync(join(tmpdir(), 'citadels-')), out = join(dir, 'tool.mjs');
const page = 'globalThis.document??={createElement:()=>({getContext:()=>null,style:{}}),addEventListener(){}};globalThis.window??=globalThis;';
await build({ entryPoints: [new URL(`${name}.ts`, import.meta.url).pathname], bundle: true, platform: 'node', format: 'esm', outfile: out, logLevel: 'warning', define: { 'import.meta.env': '{"BASE_URL":"/"}' }, banner: { js: page } });
const r = spawnSync(process.execPath, [out, ...rest], { stdio: 'inherit' });
rmSync(dir, { recursive: true, force: true });
process.exit(r.status ?? 1);
