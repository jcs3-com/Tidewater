# Tidewater — rules for changing this repo

How the system works is in [README.md](README.md). This file is what must stay true.

## Authority

- GitHub `jcs3-com/Tidewater` (`main`) is the only source of code. Cloudflare Pages project `tidewater` is the only host. Airtable base `app5wO7MKQ92y16f1` is the system of record for leads and opportunities.
- XcelHR is not a constraint on this project; ignore it.
- Claude is the operating partner and deployment agent (owner handoff, 2026-10-28; the Codex transition was abandoned and merged nothing). Ship routine, reversible fixes and already-approved copy after checks, then verify production.
- **Owner approval before merge** for anything that changes: offer prices, contract/refund terms, indexing or public launch, payments, promotional mail, production secrets, paid subscriptions, or public legal claims. Never change repository visibility to connect a tool.
- Report as changed / verified / blocked / next; label claims Known, Reported or Pending Verification.

## Business rules

- **Funding-first (v4.1, owner decision 2026-11-02).** Tidewater leads with funding: grant research, eligibility review, applications and grant/project management for hospitality-adjacent organizations in DC, Maryland and Virginia (restaurants, caterers, food producers, nonprofits, farms, markets and distributors). The Bid Desk is a secondary service for any firm pursuing government contracts; keep its 2026-11-01 audience wording. Homepage (owner decision 2026-12-14): the H1 stays the tagline; the hero subheadline covers funding and government contracts ("Tidewater tracks public funding and solicitations across DC, Maryland and Virginia, then builds the applications and proposals: for hospitality, food and service businesses, government contractors, and the nonprofits that serve them."). Order: hero, the "Open now" opportunity feed (Open/Upcoming funding plus open bids from the same Airtable records, soonest deadline first, rendered only with 4+ items; `public/scripts/opp-feed.js` drops cards past their deadline between rebuilds), the four-step process, contact CTA. Illustrative projects and the resources block live on `/projects` and `/resources`, not the homepage. Tidewater advises and manages projects; it does not collect, haul, compost or dispose of waste.
- Site architecture. Primary nav, in order: Funding Finder (`/funding-directory`), Funding Services (`/funding-services`), Resources (`/resources`), About (`/about`), Bid Desk (`/bids`); header CTA Contact (`/contact`). Supporting routes: `/projects` (illustrative scenarios), `/tools`, `/academy`, `/fundamentals`, `/fellowship`, `/ethics`, `/support`, `/careers` (`career@tidewaterbid.com`), `/opportunity-finder` (live), `/restaurant-advisory` and `/restaurant-advisory/food-waste`, plus the Bid Desk routes (`/bids`, `/pricing`, `/readiness`, `/becoming-a-contractor`, `/insights`, `/contracts/*`). `/restaurant-advisory/funding` 301s to `/funding-directory`; do not recreate a second funding directory.
- Never present illustrative projects as clients, awards or case studies. No partner or logo gallery until a permissioned first client exists. Never imply a tool, course or program is available before it is.
- Bid Desk pricing (policy v1.1, 2026-10-28) lives only in `public/scripts/pricing.js`: $1,250 under $100,000; $2,500 at $100,000 and above (exactly $100,000 is Tier II); custom quotes never below the tier. These tiers do not apply to Restaurant Advisory.
- Funding Services pricing (owner decision 2026-11-05): one flat price for a single bid or project, or the full-access retainer from $2,500/month (RFPs, proposals, submission, implementation and direct advisory, up to 30 hours/month), billed monthly in advance under a written agreement.
- No contingent or success fees, award guarantees, fabricated clients, results, credentials, addresses or government affiliation. Preserve the footer disclosures. Never name the owner's legal name as the business entity in the footer, legal pages or structured data (owner decision 2026-11-05); the founder bio on `/about` is fine. No street or mailing address anywhere on the site (owner decision 2026-11-21); the only location shown is "Capitol Hill East, Washington, DC". The business name is "Tidewater Advisory" (never "Tidewater Advisory LLC").
- Legal pages (`/privacy`, `/terms`) are short, plain and reachable only from the small print in the footer.
- Tagline, verbatim: "Funding opportunity at the source." Used as the homepage H1, footer line, structured-data slogan and social image.

## Opportunity curation

- Quality over count. An RFP is `Open` only when the official URL resolves and the due date and closing time come from the notice or latest addendum. On the due date, close it once the cutoff passes; if the cutoff cannot be confirmed, close it.
- Geography must fit DMV operators or an explicitly supported market. Each jurisdiction in `src/lib/config.ts` carries a `region`; finder fallbacks stay in the visitor's region. Keep the Charleston, SC market (owner decision).
- Funding opportunities are vetted by the owner's pipeline before they reach Airtable; anything Approved there publishes as-is (no re-verification window). Open records past their deadline show Closed. Label exactly: grant, rebate/incentive, tax incentive, loan/financing, sponsor-required (e.g. AFID Infrastructure applicants are localities), or unverified lead. Dedupe utility programs only after reading both official pages.
- Never invent values, deadlines, addenda or award data. SAMPLE records stay fictional and out of production (`DEMO_SEED=0`).
- Listings change only on rebuild. After a material Airtable change, trigger a deploy.

## Code rules

- Keep the same-origin Pages Function path. `/api/lead` must keep: consent, honeypot, optional Turnstile, the same-origin Origin/Referer gate, the two-link cap and the vendor-pitch drop (`isVendorPitch`), all covered by `tests/worker.test.mjs`. Never put `AIRTABLE_PAT` or any secret in a `PUBLIC_` variable, the repo or Drive.
- `/api/intake` (client document drop, `worker/src/intake.js`) relays uploads to the owner's Google Apps Script web app (`INTAKE_SCRIPT_URL`, shared secret `INTAKE_TOKEN`, both Pages secrets), which writes to Drive and emails the owner. Keep the same-origin gate, honeypot, Turnstile on `start`, the signed ticket on `file`/`finish`, the file-type allow-list and the 20 files / 20 MB caps, all covered by `tests/intake.test.mjs`. The page is noindex and stays out of the sitemap.
- `score.js` and `finder-logic.js` run in both browser and server; keep them dependency-free.
- Every Opportunity Finder choice must be in the matching allow-list in `worker/src/index.js` (`RESTAURANT`), or `/api/lead` rejects it with 422. Change both together and extend `tests/worker.test.mjs`.
- `/api/checkout` stays 503 unless runtime `CHECKOUT_ENABLED=1` and Stripe are set. It accepts only a listing id (`{rfp}`) for an Open, not-yet-due RFP whose `Listing Badge` is not Excluded; anything else is a 400. The amount comes only from the server tier table (`Est. Value`; blank value = $1,250). Quoted, retainer and other engagements are invoiced by hand in Stripe; there is no signed-quote payment link or `/engage` page (owner decision 2026-11-06). By owner decision (2026-11-05) there is no availability check before checkout: duplicate purchases are resolved by hand, and the checkout page carries no conditions beyond the Terms link.
- `/api/stripe-webhook` verifies `STRIPE_WEBHOOK_SECRET`, then on a paid listing checkout sets the RFP's `Listing Badge` to Secured, records the buyer in Prospects (`Lead Type` bid_purchase) and calls `PAGES_DEPLOY_HOOK` if set. Badges: blank, `Featured` (pinned first) and `Top Pick` stay for sale; `Secured` (only for listings someone bought) and `Excluded` (Tidewater has a conflict; shown publicly as "Not offered", reason never published) hide the buy button, and Excluded is refused at checkout.
- Launch flags `SITE_INDEXABLE=1` and `CHECKOUT_ENABLED=1` (owner set, 2026-11-05) are controlled by the owner in Cloudflare Pages; a code or visual deploy never changes them.

## Visual rules

- The Drive master brand board (`Tidewater-Approved-Coastal-Brand-Board.png`) is the visual authority. Tokens live in `src/styles/global.css`: deep tide `#2E4B5B`, estuary `#6B8A96`, mist `#B7C4C7`, oyster `#D8CBB8`, shell `#F7F5EF`, dark ink `#243943`, marsh `#849288` (accents only). Cormorant Garamond for display and wordmark; DM Sans for everything else; both self-hosted.
- Restrained, institutional, editorial coastal cartography, not nautical souvenir. Aerial photography; motion is allowed. Record every image's license in `docs/asset-register.md`. Regenerate `og-default.png` with `scripts/brand/render-brand-assets.mjs` whenever the tagline or lockup changes.
- Keep accessibility: alt text, visible focus, keyboard menu, dark mode, no horizontal scroll at 360px, and axe-clean light and dark on every primary route (add new routes to the test route lists). Light surfaces (cards, panels) inside `.reverse` sections need a reverse-specific style.

## Release procedure

1. Branch from `main`; make the smallest coherent change.
2. `npm ci && npm run check && DEMO_SEED=0 npm run build`, then `npm run preview` and `BASE_URL=http://127.0.0.1:8788 DEMO_SEED=0 npm run test:e2e`. Mock form delivery in browser tests; never send unsolicited production leads.
3. Open a PR; wait for the Cloudflare Pages check. Previews lack the production Airtable token, so they show an empty board.
4. Merge (squash). Production is verified only when live `/release.json` and the homepage `tidewater-commit` equal the merged SHA. Smoke-test the gates; if a real intake check is needed, send one record labelled `QA TEST - not a lead`.
5. Add a dated entry to `docs/TIDEWATER_RELEASE_LOG.md` and a receipt in Drive 37.01. Update Airtable Launch Execution only on real evidence.
