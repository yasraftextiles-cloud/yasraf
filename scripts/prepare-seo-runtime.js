import sharp from "sharp";
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { getBuildPublicConfig, getBuildCatalogue, projectRoot } from './seo-build-data.js';
import { getSeoMetadata } from '../src/utils/seo.js';
import { renderPageHtml } from '../server/seo/render.js';
import { buildSitemapXml } from '../server/seo/sitemap.js';

const dev = process.argv.includes('--dev');
const dist = join(projectRoot, 'dist');
const appShell = await readFile(join(dev ? projectRoot : dist, 'index.html'), 'utf8');
const publicConfig = getBuildPublicConfig();

// Netlify Functions bundle this module after Vite finishes building. It
// contains the exact built shell (asset hashes) and only a public API key.
// Never include a privileged key or other environment variables here.
const generated = join(projectRoot, 'server', 'seo');
await mkdir(generated, { recursive: true });
await writeFile(join(generated, 'runtime.generated.js'),
  '// Generated at build time. Do not commit.\n' +
  'export const appShell = ' + JSON.stringify(appShell) + ';\n' +
  'export const publicConfig = ' + JSON.stringify(publicConfig) + ';\n', 'utf8');

if (!dev) {
  // Rasterize the store logo for email clients without SVG support.
  await sharp(join(projectRoot, "public/yasraf-logo.svg")).resize(408).flatten({background:"#fff"}).png().toFile(join(dist, "yasraf-email.png"));
  const catalogue = await getBuildCatalogue(publicConfig);
  // Keep the homepage fast and crawler-readable without a live function call.
  await writeFile(join(dist, 'index.html'), renderPageHtml(appShell, { page: 'home', ...(catalogue || {}) }), 'utf8');
  // Private/utility and other SPA routes keep the original client application
  // but do not inherit the indexable homepage HTML or its canonical URL.
  const shellMeta = {
    ...getSeoMetadata({ page: '404' }),
    title: 'YASRAF Textiles',
    description: 'YASRAF Textiles online store.',
    robots: 'noindex, follow',
    canonicalUrl: 'https://yasraftextiles.com/',
    jsonLdData: null
  };
  await writeFile(join(dist, '__spa-shell.html'), renderPageHtml(appShell, { page: '404' }, {
    shellOnly: true, metadataOverride: shellMeta
  }), 'utf8');
  // This is a deployment snapshot only. The live /sitemap.xml is served
  // dynamically by the Netlify function and updates without a redeploy.
  if (catalogue) {
    await writeFile(join(dist, 'sitemap.xml'), buildSitemapXml(catalogue), 'utf8');
    console.log('[SEO] Snapshot: ' + catalogue.products.length + ' published products, ' + catalogue.posts.length + ' published articles.');
  }
  console.log('[SEO] Prepared initial homepage HTML, runtime routes and sitemap snapshot.');
}
