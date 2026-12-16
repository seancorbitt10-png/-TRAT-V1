# Social media management: readiness (draft)

**Connection needed:** a scheduling tool the client connects through official logins, or Meta's APIs. Strat has neither.

**Instagram publishing (read):** publishing needs an Instagram professional account and the `instagram_content_publish` (or `instagram_business_content_publish`) permission at Advanced or Standard access; images must be JPEG and hosted on a public URL; accounts are limited to 100 API-published posts in a moving 24 hours (one section of the page says 50; check the `content_publishing_limit` endpoint). Source: https://developers.facebook.com/docs/instagram-platform/content-publishing. *Read.* Advanced access goes through Meta's App Review (https://developers.facebook.com/docs/instagram-platform/app-review, *not read*).

**Human steps:** the client connects their own accounts to the scheduler; approves every post; supplies photos they have rights to.

**Rules:** FTC review and endorsement rules (see the GBP note): no fake reviews or followers, paid partnerships disclosed.

**Ban risks:** password sharing or unofficial automation tools can get client accounts locked; buying followers is banned by the FTC rule.

**Verdict:** manual version (drafts plus a third-party scheduler) works now; a Strat connector needs a Meta app and App Review.
