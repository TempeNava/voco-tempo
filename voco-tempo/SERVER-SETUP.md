# Making Pro impossible to get without paying

The extension only trusts a **signed statement from your server**. Editing browser storage or copying data from another
browser does not work: the signature must verify against the public key built into `content.js`, the statement names this
install (`iid`), and it expires after a few days. What it cannot stop: someone who edits the extension's own code. Only
features that need your server (data it holds) could ever be fully protected; themes, colours and exports run locally.

## 1. Create the signing key (once, on your computer)

```
node -e "crypto.subtle.generateKey('Ed25519',true,['sign','verify']).then(async k=>{console.log('PUBLIC ',Buffer.from(await crypto.subtle.exportKey('raw',k.publicKey)).toString('base64'));console.log('PRIVATE',Buffer.from(await crypto.subtle.exportKey('pkcs8',k.privateKey)).toString('base64'))})"
```

- Put the **PRIVATE** value in the Worker: `npx wrangler secret put SIGNING_KEY`. Never commit it or put it in the extension.
- Put the **PUBLIC** value in `content.js` as `SERVER_PUBLIC_KEY`, then `sh build.sh`.

## 2. Worker: sign what /login, /register and /me return

Every one of the three responses gets an `entitlement` field. A signed-in account without a subscription gets `until: 0`.

```js
const b64 = buf => btoa(String.fromCharCode(...new Uint8Array(buf)));
const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
let signingKey;

async function entitlement(env, user, iid) {
  if (!/^[\w-]{8,64}$/.test(iid ?? '')) throw new Response('bad install id', { status: 400 });
  signingKey ??= await crypto.subtle.importKey('pkcs8', unb64(env.SIGNING_KEY), 'Ed25519', false, ['sign']);
  const data = JSON.stringify({
    email: user.email,
    until: user.pro_until ?? 0, // ms; set ONLY by the payment webhook (or by you, see 3)
    paid: !!user.subscription_id, // true = a real subscription exists, so the "manage" button makes sense
    exp: Date.now() + 3 * 864e5, // short on purpose: a refund or chargeback stops working within 3 days
    iid,
  });
  const sig = await crypto.subtle.sign('Ed25519', signingKey, new TextEncoder().encode(data));
  return { data, sig: b64(sig) };
}
// in the handlers:  return json({ ...whatYouReturnToday, entitlement: await entitlement(env, user, body.iid) });
```

The extension ignores every other field (`until`, `paid`, `me`) in those responses, so a bug there cannot grant Pro.

## 3. Rules the Worker must follow

1. **Pro is set in exactly one place:** the verified payment webhook. Check the webhook signature (Polar's docs: HMAC over
   id + timestamp + body with your webhook secret), reject old timestamps (over 5 min) and repeated webhook ids.
2. **Match payments to accounts by an id you put into the checkout** (the account's user id, as checkout metadata), not by
   an email typed on the payment page. Create the checkout only for the signed-in account of the request token.
3. `pro_until` = the subscription's paid-until time. Cancelled: keep until that time. Refunded / revoked: set to now.
4. **Never read `until`, `paid`, `admin` or `email` of another account from a request body.** Register creates `pro_until = 0`.
5. **Free Pro for friends/yourself:** do it from your own computer, not through any route the extension can reach:
   `npx wrangler d1 execute <db> --remote --command "UPDATE users SET pro_until = 4102444800000 WHERE email = '...'"`.
   If you want an admin route, protect it with a long random `ADMIN_TOKEN` secret (constant-time compare) and keep it out of the extension.
6. Session tokens: 32 random bytes, store only their SHA-256, give them an expiry, delete on logout.
7. Passwords: unique salt per user; use the strongest PBKDF2 Workers allow; **rate-limit /login and /register** per IP and per email
   (Workers rate-limiting binding or a small D1 counter), so passwords cannot be guessed.
8. Do not add CORS headers: the extension's service worker calls the Worker, web pages never should.

## 4. Roll-out order

1. Deploy the Worker with the signing code. 2. Set `SERVER_PUBLIC_KEY`, build, publish the extension.
Existing subscribers keep their login token, so the new version fetches a signed statement on first start; nobody has to pay again.
Until `SERVER_PUBLIC_KEY` is set, nobody gets Pro (placeholder never verifies).

## 5. Check it

- New account: Pro off. Edit `chrome.storage.local` by hand (any key): still off. Copy a subscriber's `entitlement` into another
  browser: off (different install id). After you cancel a test subscription, Pro ends at `until`.
