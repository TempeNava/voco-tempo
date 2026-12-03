/* Tempo account calls. They run here, in the service worker, so the portal page never talks to the account server
 * and the login token stays out of the page's reach (the page only ever gets {status, json}). */
const API = 'https://tempo-api.naabs.workers.dev'; // TODO: your deployed Worker URL (same host as manifest.json host_permissions)
const PATHS = new Set(['/register', '/login', '/me', '/checkout', '/portal', '/logout']);

chrome.runtime.onMessage.addListener((m, sender, reply) => {
  if (sender.id !== chrome.runtime.id || m?.type !== 'api' || !PATHS.has(m.path)) return;
  (async () => {
    try {
      const { token } = await chrome.storage.local.get('token');
      const r = await fetch(API + m.path, { method: 'POST', headers: { 'content-type': 'application/json', ...(token ? { authorization: 'Bearer ' + token } : {}) }, body: JSON.stringify(m.body || {}) });
      const json = await r.json().catch(() => ({}));
      if (json.token) await chrome.storage.local.set({ token: json.token });
      if (m.path === '/logout' || (r.status === 401 && m.path !== '/login' && m.path !== '/register')) await chrome.storage.local.remove('token');
      delete json.token;
      reply({ status: r.status, json });
    } catch { reply({ status: 0, json: {} }); } // offline: the page keeps its cached Pro until it expires
  })();
  return true; // async reply
});
