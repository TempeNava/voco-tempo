# Publishing Tempo Pro: checklist

## 1. Accounts + payments
Server setup is in `server/SETUP.md` (Cloudflare Worker + D1, Polar.sh for the yearly €5 subscription, `/admin` page for free Pro).
Polar is a merchant of record: it handles EU VAT and pays you out (Estonia is on its payout list).
Check Polar's current fees and add a refund policy before charging money.

## 2. Chrome Web Store
1. Developer account: https://chrome.google.com/webstore/devconsole (one-time $5).
2. Upload `voco-tempo.zip` (manifest.json is at the zip root). Do not upload the `server/` folder.
3. Needed: name WITHOUT "VOCO" (e.g. "Tempo – student timetable"), 128×128 icon, 1280×800 screenshots, short + long description.
4. Privacy tab: single purpose = "Alternative interface for the VOCO student portal". Permissions to justify:
   - host access to opilane.siseveeb.voco.ee (to read the user's own timetable and grades),
   - host access to your Worker URL (account login and Pro status),
   - `storage` (remember the login and Pro status).
5. Privacy policy (required). It must now say: Tempo reads the user's portal data only inside their browser and never sends it anywhere. The only data on your server is the **email**, a **hashed password** and the subscription/free-Pro status. Payments are handled by Polar. Nothing is sold. How to ask for deletion (your contact email).
6. State plainly in the description that it is unofficial and not affiliated with VOCO.
7. Review takes days to ~2 weeks.

## 3. Before you charge money
- Ask VOCO/IT whether they are OK with it (they own the portal; a refusal could get you de-listed).
- Estonia: income from sales is taxable; check FIE / OÜ / e-Residency options with EMTA or an accountant. I am not a tax or legal advisor.
- You now store personal data (emails): GDPR applies. Keep the privacy policy accurate and be ready to delete an account on request.
