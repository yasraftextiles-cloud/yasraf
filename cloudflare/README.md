# YASRAF on Cloudflare Workers

Build from the repository root with the public Vite Supabase URL and publishable key configured.

1. Run `npm ci --include=optional`, then `npm run build`.
2. Run `npm run test:seo && npm run test:packages && node --test tests/cloudflare*.js`.
3. Run `node cloudflare/build-worker.mjs`. The output is `cloudflare/.generated/worker.mjs`.
4. With Miniflare 5 available (or MINIFLARE_ENTRY pointing to its JS entry), run both cloudflare/test-runtime-*.mjs files with Node. The fixture uses synthetic orders and intercepted network requests only.

Deploy as an ES module named worker.mjs to yasraf-store with nodejs_compat and compatibility date 2026-12-17. Upload dist as ASSETS excluding _headers, _redirects, groups_report.json, inventory_summary.json, gallery_preview.html and sitemap.xml. Use html_handling and not_found_handling set to none. Run the Worker first on /, /index.html, /__spa-shell.html and /404.html. Other missing assets fall through to the Worker, including dynamic XML, SEO and checkout routes.

Bind SUPABASE_URL, VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY. Store SUPABASE_SERVICE_ROLE_KEY exclusively as an encrypted Worker secret. Email notifications require an additional RESEND_API_KEY secret. Use rate limit bindings CHECKOUT_LIMIT (namespace 1001, 10/min) and TRACK_LIMIT (1002, 15/min).

Set YASRAF_PRODUCTION and YASRAF_TRANSACTIONS_ENABLED to true for yasraftextiles.com. The www host redirects to the apex. Other hosts are previews with backend transactions disabled. Never set YASRAF_SANDBOX_TRANSACTIONS on a deployment with real credentials. The frontend still uses live Supabase, so avoid admin edits and account changes during preview testing.

Configure Workers Builds on main with npm run build:cloudflare and npm run deploy:cloudflare. Provide both public VITE values at build time. Disable branch previews. Keep Netlify as a fallback during DNS transition. Verify HTTPS, canonical redirects, product variants, admin, sitemap, feed and invalid checkout requests before retiring the old host.
