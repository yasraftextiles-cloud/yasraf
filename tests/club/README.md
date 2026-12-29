# Yasraf Private Club release checklist

The feature branch is for staging. Applications start closed. Existing accounts, product prices and orders do not need backfills.

## Local verification

Run npm ci and npm run build:cloudflare. Install @electric-sql/pglite@0.6.4 with npm install --no-save --package-lock=false in the test workspace, then run node tests/club/lifecycle.mjs. The test uses in-memory PostgreSQL, simulated Auth identities and Storage metadata. It creates no hosted resources. The cart unit tests run in the Cloudflare build.

## Isolated staging

Use a Supabase test instance with the current store schema, existing RLS, private checkout schema and Storage installed. Compare pg_get_functiondef for public.create_order_checkout(jsonb) with the current production definition before merging changes. Apply supabase/migrations/20261229170000_private_club.sql to staging. The checkout replacement retains existing idempotency, stock locking, package rules, cart handling and tracking tokens. It requires service_role. Never expose its key to the browser. Point both Vite and Worker staging variables at the same staging instance.

1. Sign up two test customers. Use a separate verified administrator. Open /admin/private-club/settings and check the bank details, fee, term, application status and renewal window. Set cost defaults and review the terms. Configure an eligible product using /admin/private-club/pricing. Enable applications only in staging.
2. From /private-club/payment submit a synthetic JPG, PNG or PDF. Test an invalid file, interrupted upload, duplicate submission, rejection, new receipt and approval. Verify customer B cannot read A's proof, costs, payments, events or membership by direct API. Check admin-only 60-second signed downloads expire. Match each transfer to the bank statement before approval. Storage checks metadata, not malware or authenticity. Review and clean unreferenced uploads under a documented retention policy.
3. Test two concurrent approvals. Confirm one term, one receipt and one permanent ID. Test guest cart merge, a one-suit purchase, both package choices and stock. Confirm correct member_discount per unit and regular_unit_price on order_items. Test stale prices, changed quantities, suspended access, expiry, early and late renewals. Confirm saved historical values survive price edits.
4. Check member dashboard and admin reports. Merchandise sales exclude shipping. Costs are per-product estimates. Missing cost coverage makes contribution unavailable. Verified fees are separate. Enter lifetime programme expenses manually. Net profit requires separate accounting. In-account notices only. Early access is not advertised.

## Launch

Hold production until hosted Auth, private Storage, approval, checkout and order-history QA passes. Apply the reviewed migration before releasing the matching Worker and frontend. Configure eligible products before accepting transfers. The member price is an absolute cap for all variants and packages of the article. A lower retail price wins. No new discount is applied to products without an enabled price. Use conservative costs when packages differ. Default renewal opens 30 days before expiry. Disable applications to pause new payments without revoking existing benefits. Preserve membership records when rolling forward fixes.
