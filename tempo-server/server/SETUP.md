# Tempo server: accounts, yearly Pro, admin

One small Cloudflare Worker + a D1 database (both have a free tier that is plenty for a student-sized user base).
Payments run through Polar.sh (a merchant of record: it handles EU VAT and pays you out).
Pro = the later of **paid-until** (set by Polar) and **free-until** (set by you in `/admin`).

## 1. Polar (do it in the sandbox first: https://sandbox.polar.sh)
1. Create an organization and finish the payout/identity setup.
2. Create a product **Tempo Pro**: recurring, **yearly**, price **€5**. Copy the product id.
3. Settings → create an **organization access token** (it needs to create checkout sessions and customer sessions). Copy it.
4. After step 3 below, add a **webhook** endpoint `https://<your-worker>.workers.dev/webhook`, format "Raw", and tick all `subscription.*` events. Copy the webhook secret.
5. Check Polar's current fees and your refund policy (Settings) before going live. At the time of writing the standard rate is 5% + 50¢ plus 1.5% for non-US cards, so on €5 expect to keep roughly €4.

## 2. Cloudflare
```sh
npm i -g wrangler && wrangler login
cd server
wrangler d1 create tempo                      # copy the database_id into wrangler.toml
wrangler d1 execute tempo --remote --file=schema.sql
# edit wrangler.toml: POLAR_PRODUCT_ID, ADMIN_EMAILS (your email), database_id
wrangler secret put POLAR_TOKEN               # paste the organization access token
wrangler secret put POLAR_WEBHOOK_SECRET      # paste the webhook secret (step 1.4)
wrangler deploy                               # prints https://tempo-api.<you>.workers.dev
```
Then put that URL into **two** places of the extension: `API` in `background.js` and `host_permissions` in `manifest.json`.

## 3. Go live
- Test a full purchase in the sandbox (`POLAR_API` in `wrangler.toml` is the sandbox by default).
- Then create the product/token/webhook again in the live Polar, `wrangler secret put` the live values, set `POLAR_API = "https://api.polar.sh/v1"`, `wrangler deploy`.
- In Cloudflare add a **rate-limiting rule** for `/login` and `/register` (the Worker has none of its own).

## 4. Your admin page
1. Put your email in `ADMIN_EMAILS`, then create an account with that email in the extension (Pro sheet → Create account).
2. Open `https://<your-worker>.workers.dev/admin` and log in with it.
3. There you can search users, give **+30 days / +1 year / forever**, remove a free grant, and **reset a password** (it shows a temporary password once; hand it to the person). You can also give Pro to an email that has no account yet; it applies as soon as they sign up.
4. Give yourself "forever" there and you have free Pro. (The old console trick no longer works.)

## Things to know
- Deleting an account on request (GDPR): `wrangler d1 execute tempo --remote --command "DELETE FROM users WHERE email='x@y.ee'"` (and the same for `grants`).
- There is no "forgot password" email. The admin resets it. If that gets annoying, add an email service later.
- The Pro check in the browser is client-side (as before): a technical user can bypass it. That is accepted for €5.
- Tests for the Worker: `node server.test.mjs` (Node 22+, no installs).
