# Google Ads management: readiness (draft)

**Connection needed:** Google Ads API. Not built.

**API access (read, and it changed):** Google's page now says developer tokens were sunset on September 9, 2026 and access levels are set per Google Cloud project: Test (test accounts only), Explorer (production, 2,880 operations a day, blocked from account creation, user management, Keyword Planner services and billing), Basic (needs brand verification of the Cloud project), Standard (manual audit, about 10 business days). Source: https://developers.google.com/google-ads/api/docs/api-policy/access-levels. *Read (stored copy dated Dec 15, 2026).* The parked blueprint's "Apply for API access" step still talks about a developer token and needs rewriting.

A February 2026 Google post said applications were backlogged and advised: accounts under the requesting manager account, advertiser verification for at least one, a clear use case. Source: https://developers.google.com/ads/blog/posts/2026/02/an-update-on-google-ads-api-developer. *Read.*

**Human steps:** the client owns the ad account, billing and budget; the client links the person's manager account or adds them as a user; the client approves every campaign and budget change.

**Rules:** Google Ads advertising policies (not read this session); honest ad copy; no promised returns in the pitch.

**Ban risks:** ad account suspension for policy breaches or suspicious payments; API access revoked for misuse.

**Verdict:** highest risk and most approvals needed. Keep parked until another business is proven.
