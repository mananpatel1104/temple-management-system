# Public policy pages — Google Branding readiness

Target branch: development/heranj-ecosystem at ec2a14c or compatible successor. The official support address supplied by the owner is laxminarayantempleheranj@gmail.com. This change does not alter login configuration, SQL, records, permissions, email delivery, or remote deployment.

- Two independent static HTML documents with English, Gujarati and Hindi text and no script or private API dependency. The same public policy URLs appear on the welcome, home, verified account and More screens. The app also identifies Heranj in the HTML title and includes an accessible no-JavaScript fallback.
- Workbox precaches the public documents and their local CSS, but does not intercept those document navigations with the SPA fallback.
- Account closure and personal-information requests are support-assisted through the temple email. This does not implement automatic account deletion, set a fixed legal retention schedule, or grant new administrator permissions. The temple owner must monitor the inbox, verify the requester's identity, arrange secure review and removal or de-identification where appropriate, and record reasons for necessary retention. Do not perform bulk or blind SQL deletes of real membership, finance, or audit records.
- The owner should check these notices against actual temple practices, including permission to publish photos (especially of children), retention, data-request handling, and third-party services. Obtain appropriate legal/privacy advice before public launch where needed; the draft is not a compliance certification.
- Do not change SMTP credentials simply because the public support email is now present. Before sending devotees the URL, test that this new temple inbox receives and can respond to support messages.

## Apply and test
Use the accompanying patch on a clean compatible branch. Run lint, type-check, unit tests, and build. No Supabase migration, new service, or paid plan is required by this patch.

## Branding
After actual HTTPS Pages deployment, check the three URLs as a signed-out browser visitor:
- https://mananpatel1104.github.io/temple-management-system/
- https://mananpatel1104.github.io/temple-management-system/privacy-policy.html
- https://mananpatel1104.github.io/temple-management-system/terms-of-service.html

They must return the correct content (not a 404, error, login page or SPA fallback). Verify the controlled website in Google Search Console using an available supported ownership method. Use Google Auth Platform's Branding process and only accepted authorized domains (do not bypass verification); keep the working Supabase Google callback unchanged. Brand verification and Google authentication are separate from GitHub deployment. The Gmail sender warning and production acceptance requirements in PRODUCTION_CUTOVER.md remain applicable. Keep the rollout limited to final testing until all security, login, permission, and PWA checks are complete.
