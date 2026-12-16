# Google Business Profile management: readiness (draft)

**Connection needed:** Google Business Profile APIs. Not built.

**API access (read):** Google's prerequisites say the applying account must manage a Business Profile that is verified and active for 60+ days, the business must have a website, and you apply through the GBP API contact form ("Application for Basic API Access"). A quota of 0 QPM in Google Cloud means not approved; 300 QPM means approved. Source: https://developers.google.com/my-business/content/prereqs. *Read (stored copy dated Oct 27, 2026).*

**Human steps:** the owner adds the person as a manager (owner keeps ownership); someone with an eligible profile applies for API access; the owner approves posts and replies.

**Rules:**
- FTC rule on consumer reviews and testimonials (2024): bans fake or AI-generated reviews, buying reviews conditioned on sentiment, undisclosed insider reviews, review suppression by threats, and fake social media indicators. Source: https://www.ftc.gov/news-events/news/press-releases/2024/08/federal-trade-commission-announces-final-rule-banning-fake-reviews-testimonials. *Read.*
- Google's Fake Engagement policy: Google may block new reviews for a time, unpublish existing reviews for a time, and show consumers a warning that fake reviews were removed. Source: https://support.google.com/business/answer/14114287. *Read.*

**Ban risks:** any review gating, incentives or invented reviews puts the client's profile at risk; profile suspensions for guideline breaches (wrong address, keyword-stuffed names).

**Verdict:** a manual version (drafts plus owner posts) works now. API posting needs Google's approval, which needs an eligible, 60-day-old verified profile.
