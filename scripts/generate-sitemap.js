// Manually regenerate the static sitemap snapshot from the live public catalogue.
// Production /sitemap.xml is handled by netlify/functions/sitemap.js.
import { writeFile, mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { getBuildPublicConfig, projectRoot } from './seo-build-data.js';
import { createPublicData, loadPublicCatalogue } from '../server/seo/publicData.js';
import { buildSitemapXml } from '../server/seo/sitemap.js';

const config = getBuildPublicConfig();
if (!config) throw new Error('Configure the public Supabase URL and anon/publishable key before creating a sitemap snapshot.');
const catalogue = await loadPublicCatalogue(createPublicData(config));
const xml = buildSitemapXml(catalogue);
await mkdir(join(projectRoot, 'public'), { recursive: true });
await writeFile(join(projectRoot, 'public', 'sitemap.xml'), xml, 'utf8');
console.log('[SEO] Wrote sitemap snapshot for ' + catalogue.products.length + ' published products and ' + catalogue.posts.length + ' published articles.');
