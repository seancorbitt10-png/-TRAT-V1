# Klaviyo for Shopify stores: readiness (draft)

**Connection needed:** Klaviyo (and read-only Shopify for products). Not built.

**API (read):** Klaviyo private keys go in `Authorization: Klaviyo-API-Key …`; scopes are fixed when a key is created; keys start with `pk_` and must never be exposed client-side. For tech partners, Klaviyo recommends OAuth, which requires scopes per request and is needed for its App Marketplace. Source: https://developers.klaviyo.com/en/docs/authenticate_. *Read.* A per-person key could reuse the encrypted connections layer built for MailerLite; OAuth would need an app registration (Sean's account).

**Store access (read):** the owner gives a 4-digit collaborator request code; the partner requests access from their dashboard; only the owner or an Administrator approves; the owner chooses the permissions; collaborators don't use a staff seat. Source: https://help.shopify.com/en/manual/your-account/users/security/collaborator-accounts. *Read.* The person needs a Shopify Partner account (theirs to create).

**Human steps:** the owner approves access and every flow before it goes live; SMS only after consent and sender registration.

**Rules:** CAN-SPAM for email (see database-reactivation note); for SMS, A2P 10DLC registration and written consent (same note).

**Ban risks:** Klaviyo can suspend sending for high spam complaints; Shopify can remove collaborator access at any time.

**Verdict:** closest to the MailerLite pattern already built. Good next candidate after newsletter management.
