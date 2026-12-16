# Website build and care plan: readiness (draft)

**Connection needed:** none required; later, WordPress's REST API with an application password.

**API (read):** WordPress application passwords arrived in 5.6, work over HTTPS by default, are tied to one user, can be revoked one at a time without changing the main password, and can't be used to log in to wp-admin. Source: https://developer.wordpress.org/advanced-administration/security/application-passwords/. *Read.* That fits the encrypted connections layer (a per-site credential the client can revoke).

**Human steps:** the client registers the domain and hosting in their own name and pays for them; adds the person as a user; approves launch.

**Rules:** privacy page and cookie notice where required; accessibility work is good practice but don't promise legal compliance.

**Ban risks:** low. Hosting accounts can be suspended for unpaid bills or malware; keep backups and updates in the care plan.

**Verdict:** practical to bring back; a WordPress connector would be a small addition to the connections layer.
