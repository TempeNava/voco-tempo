/* Tempo account calls. They run here, in the service worker, so the portal page never talks to the account server
 * and the login token stays out of the page's reach (the page only ever gets {status, json}). */
const API = 'https://tempo-api.naabs.workers.dev'; // TODO: your deployed Worker URL (same host as manifest.json host_permissions)
const PATHS = new Set(['/register', '/login', '/me', '/checkout', '/portal', '/logout']);

// The page may only send the install id, plus email and password for login and register: nothing else is forwarded.
const requestBody = m => ({
  iid: String(m.body?.iid ?? ''),
  ...(m.path === '/login' || m.path === '/register'
    ? { email: String(m.body?.email ?? ''), password: String(m.body?.password ?? '') }
    : {}),
});

chrome.runtime.onMessage.addListener((m, sender, reply) => {
  if (sender.id !== chrome.runtime.id || m?.type !== 'api' || !PATHS.has(m.path)) return;
  (async () => {
    try {
      const { token } = await chrome.storage.local.get('token');
      const anonymous = m.path === '/login' || m.path === '/register';
      if (!token && !anonymous) return reply({ status: 401, json: {} }); // nothing to ask the server without a login
      const r = await fetch(API + m.path, {
        method: 'POST',
        headers: { 'content-type': 'application/json', ...(token ? { authorization: 'Bearer ' + token } : {}) },
        body: JSON.stringify(requestBody(m)),
      });
      const json = await r.json().catch(() => ({}));
      if (json.token) await chrome.storage.local.set({ token: json.token });
      if (m.path === '/logout' || (r.status === 401 && !anonymous)) await chrome.storage.local.remove('token');
      delete json.token;
      reply({ status: r.status, json });
    } catch {
      reply({ status: 0, json: {} });
    } // offline: the cached signed statement keeps working until it expires
  })();
  return true; // async reply
});
