# Database reactivation: readiness (draft)

**Connection needed:** the client's own email platform for email. For texts, a messaging provider with a registered US sender. Nothing is built.

**Human steps:** the client proves each contact agreed to hear from them; the client gives access to their own email platform; for texts, the client registers a brand and campaign (A2P 10DLC) and keeps consent records; the person and the client approve every send.

**Rules:**
- Email: CAN-SPAM requires honest headers and subject lines, a physical postal address, a working opt-out honoured within 10 business days. Source: FTC CAN-SPAM compliance guide (https://www.ftc.gov/business-guidance/resources/can-spam-act-compliance-guide-business). *Not read this session; standard and long-standing, verify the details.*
- Texts: anyone sending SMS/MMS from an application over a US 10DLC number must register a brand and a campaign that describes opt-in, opt-out and help; unregistered traffic gets carrier fees and more filtering. Source: Twilio, A2P 10DLC (https://www.twilio.com/docs/messaging/compliance/a2p-10dlc). *Read.*
- Marketing texts in the US generally need prior express written consent under the TCPA. *Not read this session; verify with a lawyer.*

**Ban risks:** carrier filtering or blocking of unregistered or complaint-heavy texts; email platforms suspend accounts with high bounce or spam-complaint rates, which old lists often have.

**Verdict:** email-only version could reuse the MailerLite connector already built. Texting needs a new connector, sender registration and consent records: Pro-tier work.
