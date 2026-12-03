import { fileURLToPath } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';
import { loadEnv } from 'vite';
import { resolvePublicConfig, createPublicData, loadPublicCatalogue } from '../server/seo/publicData.js';

export const projectRoot = fileURLToPath(new URL('..', import.meta.url));

export function getBuildPublicConfig() {
  return resolvePublicConfig({ ...loadEnv('production', projectRoot, 'VITE_SUPABASE_'), ...process.env });
}

export async function getBuildCatalogue(config = getBuildPublicConfig()) {
  if (!config) {
    console.warn('[SEO] No public Supabase configuration for this local build.');
    return null;
  }
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      return await loadPublicCatalogue(createPublicData(config));
    } catch {
      if (attempt < 2) await delay(500 * (attempt + 1));
    }
  }
  // Runtime functions return 503 rather than an empty sitemap if the live
  // catalogue is temporarily unavailable. Preserve the last known snapshot.
  console.warn('[SEO] Catalogue snapshot unavailable during build; retaining the checked-in snapshot.');
  return null;
}
