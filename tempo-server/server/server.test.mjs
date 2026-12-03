import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import worker from './worker.js';

const db = new DatabaseSync(':memory:');
db.exec(readFileSync(new URL('./schema.sql', import.meta.url), 'utf8'));
const stmt = sql => ({ bind: (...a) => { const s = db.prepare(sql); return {
  run: async () => { s.run(...a); return {}; }, first: async () => s.get(...a) ?? null, all: async () => ({ results: s.all(...a) }), _run: () => s.run(...a) }; } });
const DB = { prepare: stmt, batch: async list => { for (const x of list) x._run(); } };
const env = { DB, ADMIN_EMAILS: 'boss@x.ee', POLAR_PRODUCT_ID: 'prod1', POLAR_TOKEN: 'tok', POLAR_WEBHOOK_SECRET: 'whsec_' + Buffer.from('supersecretvalue').toString('base64') };

const call = async (path, body, token, method = 'POST', headers = {}) => {
  const r = await worker.fetch(new Request('https://t.dev' + path, { method, headers: { 'content-type': 'application/json', ...(token ? { authorization: 'Bearer ' + token } : {}), ...headers }, body: method === 'GET' ? undefined : (typeof body === 'string' ? body : JSON.stringify(body ?? {})) }), env);
  return { s: r.status, j: await r.json().catch(() => ({})) };
};

// register / login
assert.equal((await call('/register', { email: 'bad', password: 'longenough' })).s, 400);
assert.equal((await call('/register', { email: 'a@x.ee', password: 'short' })).s, 400);
const a = await call('/register', { email: ' A@x.ee ', password: 'password1' });
assert.equal(a.s, 200); assert.equal(a.j.me.email, 'a@x.ee'); assert.equal(a.j.me.until, 0);
assert.equal((await call('/register', { email: 'a@x.ee', password: 'password1' })).s, 409);
assert.equal((await call('/login', { email: 'a@x.ee', password: 'wrongpass1' })).s, 401);
const l = await call('/login', { email: 'A@x.ee', password: 'password1' });
assert.equal(l.s, 200);
assert.equal((await call('/me', null, null, 'GET')).s, 401);
assert.equal((await call('/me', null, l.j.token, 'GET')).j.email, 'a@x.ee');

// non-admin is blocked
assert.equal((await call('/admin/users', {}, l.j.token)).s, 403);

// admin grants Pro to an email with NO account yet, then that person registers and has Pro
const boss = (await call('/register', { email: 'boss@x.ee', password: 'password1' })).j;
assert.equal(boss.me.admin, true);
const g = await call('/admin/grant', { email: 'later@x.ee', days: 30 }, boss.token);
assert.equal(g.s, 200);
const later = (await call('/register', { email: 'later@x.ee', password: 'password1' })).j;
assert.ok(later.me.until > Date.now() + 29 * 864e5 && later.me.until < Date.now() + 31 * 864e5);
assert.equal(later.me.paid, false);
assert.equal((await call('/admin/grant', { email: 'later@x.ee', days: 'forever' }, boss.token)).j.until > 2e14, true);
const list = await call('/admin/users', { q: 'later' }, boss.token);
assert.equal(list.j.users.length, 1); assert.ok(list.j.users[0].grant_until > 2e14);
await call('/admin/revoke', { email: 'later@x.ee' }, boss.token);
assert.equal((await call('/me', null, later.token, 'GET')).j.until, 0);

// reset password kills sessions and gives a working temp password
const rs = await call('/admin/reset', { email: 'a@x.ee' }, boss.token);
assert.equal((await call('/me', null, l.j.token, 'GET')).s, 401);
assert.equal((await call('/login', { email: 'a@x.ee', password: rs.j.password })).s, 200);

// webhook: signing (new scheme = base64-decoded key; old scheme = raw string key)
const { createHmac } = await import('node:crypto');
const uid = db.prepare("SELECT id FROM users WHERE email='a@x.ee'").get().id;
const sign = (body, key, ts = Math.floor(Date.now() / 1e3), id = 'msg_1') => ({ 'webhook-id': id, 'webhook-timestamp': String(ts), 'webhook-signature': 'v1,' + createHmac('sha256', key).update(`${id}.${ts}.${body}`).digest('base64') });
const newKey = Buffer.from('supersecretvalue'), oldKey = Buffer.from(env.POLAR_WEBHOOK_SECRET);
const end = new Date(Date.now() + 365 * 864e5).toISOString();
const ev = (type, status, ext = uid) => JSON.stringify({ type, data: { status, current_period_end: end, customer: { external_id: ext, email: 'a@x.ee' } } });
let body = ev('subscription.active', 'active');
assert.equal((await call('/webhook', body, null, 'POST', { ...sign(body, newKey) })).s, 200);
let t = await call('/login', { email: 'a@x.ee', password: rs.j.password });
assert.equal(t.j.me.paid, true); assert.ok(Math.abs(t.j.me.until - Date.parse(end)) < 1000);
assert.equal((await call('/checkout', {}, t.j.token)).j.error, 'already');
assert.equal((await call('/webhook', body, null, 'POST', { ...sign(body, 'wrongkey') })).s, 401);
assert.equal((await call('/webhook', body, null, 'POST', { ...sign(body, newKey, Math.floor(Date.now() / 1e3) - 3600) })).s, 401);
body = ev('subscription.canceled', 'active'); // cancel at period end keeps access
await call('/webhook', body, null, 'POST', sign(body, oldKey)); // old scheme accepted too
assert.equal((await call('/me', null, t.j.token, 'GET')).j.paid, true);
body = ev('subscription.revoked', 'canceled', null);   // matched by email when external id is missing
await call('/webhook', body, null, 'POST', sign(body, newKey));
assert.equal((await call('/me', null, t.j.token, 'GET')).j.paid, false);

// checkout + portal call Polar with the right payload
const seen = [];
globalThis.fetch = async (url, o) => { seen.push([url, JSON.parse(o.body), o.headers.authorization]); return new Response(JSON.stringify({ url: 'https://pay/x', customer_portal_url: 'https://portal/x' })); };
const co = await call('/checkout', {}, t.j.token);
assert.equal(co.j.url, 'https://pay/x');
assert.deepEqual(seen[0][1], { products: ['prod1'], external_customer_id: uid, customer_email: 'a@x.ee' });
assert.equal(seen[0][2], 'Bearer tok');
assert.equal((await call('/portal', {}, t.j.token)).j.url, 'https://portal/x');
console.log('server tests passed');
