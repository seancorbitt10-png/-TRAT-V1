# Parked blueprints

Since Dec 17, 2026 $TRAT centers on one business: missed-call recovery for home-service shops (`src/data/businesses/missed-call-recovery.json`). These nine are complete and still validated (`npm test`), but the app does not load them.

To bring one back as a new industry module: move its JSON file into `src/data/businesses/` and its playbook into `src/data/playbooks/`, give it handoff gates, `why` lines, directions and FAQs (see `missed-call-recovery.json`), and take its entry off the Coming soon list in `src/data/catalog.json` if it is there.

Parked: resume-linkedin-rewrites (Free), gbp-management, social-media-management, virtual-staging (Go), newsletter-management, website-care-plan (Plus), klaviyo-shopify, google-ads-management, database-reactivation (Pro).
Live: missed-call-recovery (Go).

`newsletter-management.json` stays as the run-engine test fixture (`scripts/test-run.mjs`).

Draft playbooks are in `playbooks/`, and readiness notes for eight of them are in `readiness/`. Both are drafts and are not loaded by the app.
