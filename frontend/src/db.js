// Talks to the Python backend. Same small interface the screens already use.
let token = localStorage.getItem('lg_token') || '', cache = null;
const subs = new Set();
export const getToken = () => token;
export const setToken = (t) => { token = t || ''; t ? localStorage.setItem('lg_token', t) : (localStorage.removeItem('lg_token'), localStorage.removeItem('lg_uid')); cache = null; };
async function req(path, method = 'GET', body) {
  const r = await fetch('/api' + path, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) {
    if (r.status === 401 && token) { setToken(''); location.reload(); }
    const d = j.detail;
    throw new Error(typeof d === 'string' ? d : Array.isArray(d) ? d.map((x) => x.msg).join(', ') : 'Request failed');
  }
  return j;
}
export async function refresh() { if (!token) return; try { cache = await req('/data'); subs.forEach((f) => f()); } catch (e) {} }
refresh(); // load right away when a saved login exists
setInterval(refresh, 4000);
document.addEventListener('visibilitychange', () => !document.hidden && refresh());
const snap = (n) => ({ docs: (cache[n] || []).map(({ id, ...v }) => ({ id, data: () => v })), metadata: { fromCache: false } });
const path = (c, id) => (c === 'users' ? '/users' : '/c/' + c) + (id ? '/' + id : '');
export const db = {
  collection: (n) => ({
    onSnapshot(next) { const f = () => cache && next(snap(n)); subs.add(f); f(); return () => subs.delete(f); },
    async add(d) { const r = await req(path(n), 'POST', d); await refresh(); return r; },
  }),
  doc: (p) => { const [n, id] = p.split('/'); return {
    async update(d) { await req(path(n, id), 'PATCH', d); await refresh(); },
    async delete() { await req(path(n, id), 'DELETE'); await refresh(); },
  }; },
};
export const api = {
  status: () => req('/status'),
  login: (b) => req('/login', 'POST', b), setup: (b) => req('/setup', 'POST', b), recover: (b) => req('/recover', 'POST', b),
  logout: async () => { try { await req('/logout', 'POST'); } catch (e) {} setToken(''); },
  createUser: async (b) => { const r = await req('/users', 'POST', b); await refresh(); return r; },
  resetPassword: (id, password) => req('/users/' + id + '/password', 'POST', { password }),
  newRecovery: () => req('/me/recovery', 'POST'),
  settlement: (off, from, to) => req('/settlement?office=' + off + '&period_from=' + from + '&period_to=' + to),
  async importExcel(office, file, commit) {
    const fd = new FormData(); fd.append('file', file);
    const r = await fetch('/api/import/excel?office=' + office + '&commit=' + commit, { method: 'POST', headers: { Authorization: 'Bearer ' + token }, body: fd });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(typeof j.detail === 'string' ? j.detail : 'Import failed');
    return j;
  },
  async exportJson() {
    const r = await fetch('/api/export', { headers: { Authorization: 'Bearer ' + token } });
    const a = document.createElement('a'); a.href = URL.createObjectURL(await r.blob());
    a.download = 'ledger-backup-' + new Date().toISOString().slice(0, 10) + '.json'; a.click();
  },
};
