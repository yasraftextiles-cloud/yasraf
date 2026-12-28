import { build } from 'esbuild';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
await build({
  entryPoints: [resolve(root,'cloudflare/worker.js')],
  minify:true, bundle:true, platform:'node', format:'esm', target:'es2022',
  outfile: resolve(root,'cloudflare/.generated/worker.mjs'),
  banner:{js:'import {createRequire} from "node:module"; const require = createRequire(import.meta.url);'},
  logLevel:'info'
});
