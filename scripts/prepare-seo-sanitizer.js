import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const require = createRequire(import.meta.url);

// Current sanitize-html requires the ESM-only htmlparser2. Some AWS Lambda
// runtimes disable CommonJS require(ESM) even when the build uses Node 22.
// Bundle the maintained sanitizer and its dependencies as a single CommonJS
// module so the function does not depend on that experimental interop flag.
await build({
  entryPoints: [require.resolve('sanitize-html')],
  outfile: fileURLToPath(new URL('../server/seo/sanitizer.generated.cjs', import.meta.url)),
  bundle: true,
  platform: 'node',
  target: 'node18',
  format: 'cjs',
  legalComments: 'inline',
  minify: true,
  logLevel: 'warning'
});
