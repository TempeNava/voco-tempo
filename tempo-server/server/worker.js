/* Tempo accounts + yearly Pro billing. Cloudflare Worker + D1.
 * vars:    POLAR_PRODUCT_ID, ADMIN_EMAILS (comma list), POLAR_API (default https://api.polar.sh/v1), SUCCESS_URL (optional)
 * secrets: POLAR_TOKEN (organization access token), POLAR_WEBHOOK_SECRET, SIGNING_KEY
 * Pro = max(users.paid_until [set by Polar webhook], grants.until [set by an admin]). */
const FOREVER = 253402300799000; // year 9999
const DAY = 864e5;
const enc = new TextEncoder();
const J = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { 'content-type': 'application/json' } });
const hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
const rand = n => hex(crypto.getRandomValues(new Uint8Array(n)));
const sha = async s => hex(await crypto.subtle.digest('SHA-256', enc.encode(s)));
const b64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0)); // Decoder used by verifyHook
const norm = e => String(e || '').trim().toLowerCase();

const bufToB64 = buf => btoa(String.fromCharCode(...new Uint8Array(buf)));
const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
let signingKey;

async function entitlement(env, user, iid) {
  if (!/^[\w-]{8,64}$/.test(iid ?? '')) throw new Response('bad install id', { status: 400 });
  signingKey ??= await crypto.subtle.importKey('pkcs8', unb64(env.SIGNING_KEY), 'Ed25519', false, ['sign']);
  const g = await env.DB.prepare('SELECT until FROM grants WHERE email = ?').bind(user.email).first();
  const until = Math.max(user.paid_until || 0, g?.until || 0);
  const data = JSON.stringify({
    email: user.email,
    until,
    paid: (user.paid_until || 0) > Date.now(),
    exp: Date.now() + 3 * 864e5,
    iid,
  });
  const sig = await crypto.subtle.sign('Ed25519', signingKey, enc.encode(data));
  return { data, sig: bufToB64(sig) };
}

async function hashPw(pw, salt) {
  const k = await crypto.subtle.importKey('raw', enc.encode(pw), 'PBKDF2', false, ['deriveBits']);
  return hex(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode(salt), iterations: 100000 }, k, 256));
}

async function newSession(env, userId) {
  const token = rand(32);
  await env.DB.prepare('INSERT INTO sessions (token_hash, user_id, exp) VALUES (?,?,?)').bind(await sha(token), userId, Date.now() + 365 * DAY).run();
  return token;
}

async function authed(req, env) {
  const t = (req.headers.get('authorization') || '').replace(/^Bearer /, '');
  if (!t) return null;
  return env.DB.prepare('SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ? AND s.exp > ?').bind(await sha(t), Date.now()).first();
}

const isAdmin = (env, u) => !!u && String(env.ADMIN_EMAILS || '').toLowerCase().split(',').map(s => s.trim()).includes(u.email);

async function me(env, u) {
  const g = await env.DB.prepare('SELECT until FROM grants WHERE email = ?').bind(u.email).first();
  const until = Math.max(u.paid_until || 0, g?.until || 0);
  return { email: u.email, until, paid: (u.paid_until || 0) > Date.now(), admin: isAdmin(env, u) };
}

/* Polar uses Standard Webhooks. Secrets made before 2026-09-08 sign with the raw "whsec_…" string as key, newer ones with its base64-decoded part: accept either. */
async function verifyHook(req, env, body) {
  const id = req.headers.get('webhook-id'), ts = req.headers.get('webhook-timestamp'), sigs = req.headers.get('webhook-signature');
  if (!id || !ts || !sigs || Math.abs(Date.now() / 1e3 - +ts) > 300) return false;
  const secret = env.POLAR_WEBHOOK_SECRET || '';
  const keys = [enc.encode(secret)];
  try { keys.push(b64(secret.replace(/^whsec_/, ''))); } catch { /* not base64: raw key only */ }
  for (const raw of keys) {
    const key = await crypto.subtle.importKey('raw', raw, { name: 'HMAC', hash: 'SHA-256' }, false, ['verify']);
    for (const s of sigs.split(' ')) {
      const [v, sig] = s.split(',');
      if (v !== 'v1' || !sig) continue;
      try { if (await crypto.subtle.verify('HMAC', key, b64(sig), enc.encode(`${id}.${ts}.${body}`))) return true; } catch { /* malformed signature */ }
    }
  }
  return false;
}

async function webhook(req, env) {
  const body = await req.text();
  if (!(await verifyHook(req, env, body))) return J({ error: 'sig' }, 401);
  const ev = JSON.parse(body), d = ev.data || {};
  if (String(ev.type).startsWith('subscription.')) {
    const end = Date.parse(d.current_period_end);
    // "canceled at period end" still has status active until then, so access runs to the paid end; anything else means no access
    const until = ['active', 'trialing'].includes(d.status) && end ? end : 0;
    await env.DB.prepare('UPDATE users SET paid_until = ? WHERE id = ? OR email = ?').bind(until, d.customer?.external_id || '-', norm(d.customer?.email)).run();
  }
  return J({ ok: true });
}

async function polar(env, path, body) {
  const r = await fetch((env.POLAR_API || 'https://api.polar.sh/v1') + path, { method: 'POST', headers: { authorization: 'Bearer ' + env.POLAR_TOKEN, 'content-type': 'application/json' }, body: JSON.stringify(body) });
  return { ok: r.ok, json: await r.json().catch(() => ({})) };
}

async function admin(path, req, env, u) {
  const b = await req.json().catch(() => ({})), email = norm(b.email);
  if (path === '/admin/users') {
    const { results } = await env.DB.prepare(`SELECT e.email, u.paid_until, g.until AS grant_until, u.created
      FROM (SELECT email FROM users UNION SELECT email FROM grants) e LEFT JOIN users u ON u.email = e.email LEFT JOIN grants g ON g.email = e.email
      WHERE e.email LIKE ? ORDER BY e.email LIMIT 100`).bind('%' + norm(b.q) + '%').all();
    return J({ users: results });
  }
  if (!email.includes('@')) return J({ error: 'email' }, 400);
  if (path === '/admin/grant') { // works for emails that have no account yet: the grant is matched by email
    const until = b.days === 'forever' ? FOREVER : Date.now() + Math.min(Math.max(+b.days || 0, 1), 3650) * DAY;
    await env.DB.prepare('INSERT INTO grants (email, until) VALUES (?,?) ON CONFLICT(email) DO UPDATE SET until = excluded.until').bind(email, until).run();
    return J({ ok: true, until });
  }
  if (path === '/admin/revoke') { await env.DB.prepare('DELETE FROM grants WHERE email = ?').bind(email).run(); return J({ ok: true }); }
  if (path === '/admin/reset') { // no email sending: the admin hands the temporary password over
    const t = await env.DB.prepare('SELECT id FROM users WHERE email = ?').bind(email).first();
    if (!t) return J({ error: 'none' }, 404);
    const pw = rand(6), salt = rand(16);
    await env.DB.batch([
      env.DB.prepare('UPDATE users SET hash = ?, salt = ? WHERE id = ?').bind(await hashPw(pw, salt), salt, t.id),
      env.DB.prepare('DELETE FROM sessions WHERE user_id = ?').bind(t.id),
    ]);
    return J({ password: pw });
  }
  return J({ error: 'not found' }, 404);
}

export default {
  async fetch(req, env) {
    const path = new URL(req.url).pathname;
    try {
      if (req.method === 'GET' && path === '/admin') return new Response(ADMIN_HTML, { headers: { 'content-type': 'text/html; charset=utf-8', 'content-security-policy': "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'; form-action 'none'" } });
      if (req.method !== 'POST' && req.method !== 'GET') return J({ error: 'method' }, 405);
      if (path === '/webhook' && req.method === 'POST') return await webhook(req, env);

      if (path === '/register' || path === '/login') {
        if (req.method !== 'POST') return J({ error: 'method' }, 405);
        const b = await req.json().catch(() => ({})), email = norm(b.email), pw = String(b.password || '');
        // shortcut: no login rate limit; add a Cloudflare rate-limiting rule on /login and /register before real traffic
        if (path === '/register') {
          if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 200) return J({ error: 'email' }, 400);
          if (pw.length < 8 || pw.length > 200) return J({ error: 'password' }, 400);
          const id = rand(8), salt = rand(16);
          try { await env.DB.prepare('INSERT INTO users (id, email, hash, salt, created) VALUES (?,?,?,?,?)').bind(id, email, await hashPw(pw, salt), salt, Date.now()).run(); }
          catch { return J({ error: 'exists' }, 409); }
          const newUser = { id, email, paid_until: 0 };
          return J({
            token: await newSession(env, id),
            me: await me(env, newUser),
            entitlement: await entitlement(env, newUser, b.iid),
          });
        }
        const u = await env.DB.prepare('SELECT * FROM users WHERE email = ?').bind(email).first();
        if (!u || (await hashPw(pw, u.salt)) !== u.hash) return J({ error: 'bad' }, 401);
        return J({
          token: await newSession(env, u.id),
          me: await me(env, u),
          entitlement: await entitlement(env, u, b.iid),
        });
      }

      const u = await authed(req, env);
      if (!u) return J({ error: 'auth' }, 401);
      if (path === '/me') {
        const b = await req.json().catch(() => ({}));
        return J({
          ...(await me(env, u)),
          entitlement: await entitlement(env, u, b.iid),
        });
      }
      if (path === '/logout') { await env.DB.prepare('DELETE FROM sessions WHERE user_id = ?').bind(u.id).run(); return J({ ok: true }); }
      if (path === '/checkout') {
        if ((u.paid_until || 0) > Date.now()) return J({ error: 'already' }, 409);
        const r = await polar(env, '/checkouts/', { products: [env.POLAR_PRODUCT_ID], external_customer_id: u.id, customer_email: u.email, ...(env.SUCCESS_URL ? { success_url: env.SUCCESS_URL } : {}) });
        return r.ok && r.json.url ? J({ url: r.json.url }) : J({ error: 'polar' }, 502);
      }
      if (path === '/portal') {
        const r = await polar(env, '/customer-sessions/', { external_customer_id: u.id });
        return r.ok && r.json.customer_portal_url ? J({ url: r.json.customer_portal_url }) : J({ error: 'polar' }, 502);
      }
      if (path.startsWith('/admin/')) return isAdmin(env, u) ? await admin(path, req, env, u) : J({ error: 'forbidden' }, 403);
      return J({ error: 'not found' }, 404);
    } catch (e) {
      if (e instanceof Response) return e;
      return J({ error: 'server' }, 500);
    }
  },
};

const ADMIN_HTML = `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Tempo admin</title>
<style>body{font:16px/1.5 system-ui,sans-serif;max-width:900px;margin:32px auto;padding:0 16px;color:#12201b}input,button{font:inherit;padding:8px 12px;border-radius:8px;border:1px solid #999}button{cursor:pointer;background:#17624a;color:#fff;border-color:#17624a}button.g{background:#fff;color:#12201b;border-color:#999}
table{border-collapse:collapse;width:100%;margin-top:16px}td,th{border-bottom:1px solid #ddd;padding:8px;text-align:left;vertical-align:middle}td:last-child{display:flex;gap:6px;flex-wrap:wrap}.row{display:flex;gap:8px;flex-wrap:wrap}.e{color:#b3261e}</style>
<h1>Tempo admin</h1><p id="msg" class="e"></p>
<form id="login" class="row"><input name="email" type="email" placeholder="admin email" required><input name="password" type="password" placeholder="password" required><button>Log in</button></form>
<div id="app" hidden>
 <div class="row"><input id="q" placeholder="search email"><button id="go">Search</button></div>
 <div class="row" style="margin-top:12px"><input id="ne" type="email" placeholder="give Pro to any email (account not needed)"><button data-d="30">+30 days</button><button data-d="365">+1 year</button><button data-d="forever">Forever</button></div>
 <table><thead><tr><th>Email</th><th>Paid until</th><th>Free until</th><th></th></tr></thead><tbody id="t"></tbody></table>
</div>
<script>
const $=s=>document.querySelector(s),msg=$('#msg');let tok=sessionStorage.getItem('t')||'';
const post=async(p,b)=>{const r=await fetch(p,{method:'POST',headers:{'content-type':'application/json',authorization:'Bearer '+tok},body:JSON.stringify(b||{})});return{s:r.status,j:await r.json().catch(()=>({}))}};
const fmt=x=>!x||x<Date.now()?'–':x>2e14?'forever':new Date(x).toISOString().slice(0,10);
async function list(){const r=await post('/admin/users',{q:$('#q').value});if(r.s!==200){tok='';sessionStorage.removeItem('t');$('#app').hidden=true;$('#login').hidden=false;msg.textContent=r.s===403?'This account is not an admin.':'Please log in.';return}
 msg.textContent='';$('#login').hidden=true;$('#app').hidden=false;const t=$('#t');t.textContent='';
 for(const u of r.j.users){const tr=t.insertRow();tr.insertCell().textContent=u.email;tr.insertCell().textContent=fmt(u.paid_until);tr.insertCell().textContent=fmt(u.grant_until);const c=tr.insertCell();
  for(const[l,d]of[['+30d',30],['+1y',365],['forever','forever']]){const b=document.createElement('button');b.textContent=l;b.onclick=()=>act('/admin/grant',{email:u.email,days:d});c.append(b)}
  for(const[l,p]of[['remove free','/admin/revoke'],['reset password','/admin/reset']]){const b=document.createElement('button');b.className='g';b.textContent=l;b.onclick=async()=>{if(p==='/admin/reset'&&!confirm('Reset password for '+u.email+'?'))return;const r=await act(p,{email:u.email});if(r&&r.j.password)prompt('Temporary password (give it to the user, shown once):',r.j.password)};c.append(b)}}}
async function act(p,b){const r=await post(p,b);if(r.s!==200)msg.textContent='Failed: '+(r.j.error||r.s);else list();return r}
$('#login').onsubmit=async e=>{e.preventDefault();const f=e.target,r=await fetch('/login',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({email:f.email.value,password:f.password.value})});const j=await r.json().catch(()=>({}));if(!j.token){msg.textContent='Wrong email or password.';return}tok=j.token;sessionStorage.setItem('t',tok);list()};
$('#go').onclick=list;$('#q').onkeydown=e=>{if(e.key==='Enter')list()};
document.querySelectorAll('[data-d]').forEach(b=>b.onclick=()=>act('/admin/grant',{email:$('#ne').value,days:b.dataset.d}));
if(tok)list();
</script>`;