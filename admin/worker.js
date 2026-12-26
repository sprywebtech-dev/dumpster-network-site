/**
 * Price admin: one sign-in, all eight websites. Static page in admin/public/, prices in the shared database.
 * Secret: ADMIN_PASSWORD (at least 12 characters). Changing it signs everyone out.
 * Cloudflare Turnstile guards the sign-in once TURNSTILE_SITEKEY is set (wrangler.jsonc). It then needs the secret
 * TURNSTILE_SECRET too: without it nobody can sign in.
 */
import catalog from './catalog.json';

const SESSION_DAYS = 30;
const MAX_FAILURES = 8; // per IP address in 15 minutes
const WINDOW = 15 * 60;
const MAX_CHANGES = 3000;

const FIELDS = [
  ...[10, 20, 30].flatMap((size) => [`haul_${size}`, `daily_${size}`, `tonnage_${size}`]),
  ...Array.from({ length: 10 }, (_, i) => `junk_${i + 1}`),
];
const WASTE_FIELDS = ['waste_commercial', 'waste_residential'];
const allowed = new Map(catalog.map((site) => [site.key, {
  cities: new Set(site.cities.map((city) => city.slug)),
  fields: new Set(site.waste ? [...FIELDS, ...WASTE_FIELDS] : FIELDS),
}]));

const json = (data, status = 200, headers = {}) =>
  new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...headers } });

const encoder = new TextEncoder();
const digest = (text) => crypto.subtle.digest('SHA-256', encoder.encode(text));
const safeEqual = async (a, b) => crypto.subtle.timingSafeEqual(await digest(a), await digest(b));

async function sign(expires, env) {
  const key = await crypto.subtle.importKey('raw', await digest(`price-admin-session:${env.ADMIN_PASSWORD}`), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const signature = await crypto.subtle.sign('HMAC', key, encoder.encode(String(expires)));
  return btoa(String.fromCharCode(...new Uint8Array(signature))).replace(/[+/=]/g, (c) => ({ '+': '-', '/': '_', '=': '' })[c]);
}
async function signedIn(request, env) {
  const [, expires, signature] = request.headers.get('Cookie')?.match(/(?:^|;\s*)price_admin=(\d+)\.([\w-]+)/) ?? [];
  if (!expires || Number(expires) < Date.now() / 1000) return false;
  return safeEqual(signature, await sign(expires, env));
}
const cookie = (value, maxAge) => `price_admin=${value}; Path=/; Max-Age=${maxAge}; HttpOnly; Secure; SameSite=Strict`;

// Asks Cloudflare whether the visitor passed the check on the sign-in page. Any doubt counts as a no.
async function passedTurnstile(token, ip, env) {
  if (typeof token !== 'string' || !token || token.length > 2048) return false;
  let result;
  try {
    const response = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      body: new URLSearchParams({ secret: env.TURNSTILE_SECRET, response: token, remoteip: ip }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) throw new Error(`siteverify ${response.status}`);
    result = await response.json();
  } catch (error) {
    console.error('Turnstile could not be reached', error);
    return false;
  }
  // Cloudflare's public test keys (local preview only) return no action, and "example.com" as the hostname.
  const rightAction = result.action === 'login' || result.metadata?.result_with_testing_key === true;
  const hostnames = (env.TURNSTILE_HOSTNAMES ?? '').split(',').map((name) => name.trim()).filter(Boolean);
  if (result.success === true && rightAction && hostnames.includes(result.hostname)) return true;
  console.warn('Turnstile said no', JSON.stringify({ errors: result['error-codes'], action: result.action, hostname: result.hostname }));
  return false;
}

async function login(request, env) {
  const ip = request.headers.get('CF-Connecting-IP') ?? 'local';
  const now = Math.floor(Date.now() / 1000);
  const { failures } = await env.DB.prepare('SELECT COUNT(*) AS failures FROM login_failures WHERE ip = ? AND failed_at > ?').bind(ip, now - WINDOW).first();
  if (failures >= MAX_FAILURES) return json({ error: 'Too many tries. Please wait 15 minutes and try again.' }, 429);

  const { password, turnstile } = await request.json();
  if (env.TURNSTILE_SITEKEY) {
    if (!env.TURNSTILE_SECRET) return json({ error: 'The security check has not been set up yet.' }, 503);
    if (!(await passedTurnstile(turnstile, ip, env))) return json({ error: 'The security check did not go through. Please try again.' }, 403);
  }
  if (typeof password !== 'string' || !(await safeEqual(password, env.ADMIN_PASSWORD))) {
    await env.DB.batch([
      env.DB.prepare('INSERT INTO login_failures (ip, failed_at) VALUES (?, ?)').bind(ip, now),
      env.DB.prepare('DELETE FROM login_failures WHERE failed_at < ?').bind(now - WINDOW),
    ]);
    return json({ error: 'That password is not right.' }, 401);
  }
  const expires = now + SESSION_DAYS * 86400;
  return json({ ok: true }, 200, { 'Set-Cookie': cookie(`${expires}.${await sign(expires, env)}`, SESSION_DAYS * 86400) });
}

async function loadPrices(env) {
  const { results } = await env.DB.prepare('SELECT site, city, field, value FROM prices').all();
  const prices = {};
  for (const { site, city, field, value } of results) ((prices[site] ??= {})[city] ??= {})[field] = value;
  const sites = catalog.map(({ port, ...site }) => ({ ...site, url: env.LOCAL_PREVIEW ? `http://localhost:${port}` : `https://${site.domain}` }));
  return json({ sites, prices });
}

async function savePrices(request, env) {
  const { changes } = await request.json();
  if (!Array.isArray(changes) || !changes.length || changes.length > MAX_CHANGES) return json({ error: 'Nothing to save.' }, 400);
  const clean = [];
  for (const change of changes) {
    const site = allowed.get(change?.site);
    if (!site?.cities.has(change.city) || !site.fields.has(change.field) || typeof change.value !== 'string') return json({ error: 'That price does not exist.' }, 400);
    const value = change.value.replace(/\s+/g, ' ').trim() || 'Call';
    if (value.length > 300) return json({ error: 'A price can be up to 300 characters long.' }, 400);
    clean.push({ site: change.site, city: change.city, field: change.field, value });
  }
  // One transaction: either every price is saved or none.
  const list = JSON.stringify(clean);
  const now = new Date().toISOString();
  const rows = `SELECT value ->> 'site' AS site, value ->> 'city' AS city, value ->> 'field' AS field, value ->> 'value' AS new_value FROM json_each(?1)`;
  const [history] = await env.DB.batch([
    env.DB.prepare(`INSERT INTO price_history (site, city, field, old_value, new_value, changed_at)
      SELECT c.site, c.city, c.field, COALESCE(p.value, 'Call'), c.new_value, ?2 FROM (${rows}) c
      LEFT JOIN prices p ON p.site = c.site AND p.city = c.city AND p.field = c.field
      WHERE COALESCE(p.value, 'Call') <> c.new_value`).bind(list, now),
    env.DB.prepare(`INSERT INTO prices (site, city, field, value, updated_at)
      SELECT site, city, field, new_value, ?2 FROM (${rows}) WHERE true
      ON CONFLICT (site, city, field) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at WHERE value <> excluded.value`).bind(list, now),
  ]);
  return json({ saved: clean, changed: history.meta.changes });
}

async function recentChanges(env) {
  const { results } = await env.DB.prepare('SELECT id, site, city, field, old_value, new_value, changed_at FROM price_history ORDER BY id DESC LIMIT 100').all();
  return json({ changes: results });
}

// iPhones and Safari only play a video that can be sent in parts, which static files on Cloudflare do not do.
async function howToVideo(request, env) {
  const range = request.headers.get('Range')?.match(/^bytes=(\d*)-(\d*)$/);
  if (!range || !(range[1] || range[2])) {
    const file = await env.ASSETS.fetch(request);
    const response = new Response(file.body, file);
    response.headers.set('Accept-Ranges', 'bytes');
    return response;
  }
  const file = await env.ASSETS.fetch(new Request(request.url));
  if (file.status !== 200) return file;
  const bytes = await file.arrayBuffer();
  const size = bytes.byteLength;
  const start = range[1] ? Number(range[1]) : Math.max(0, size - Number(range[2]));
  const end = range[1] && range[2] ? Math.min(Number(range[2]), size - 1) : size - 1;
  const headers = new Headers(file.headers);
  headers.delete('Content-Length');
  headers.set('Accept-Ranges', 'bytes');
  if (start > end) {
    headers.set('Content-Range', `bytes */${size}`);
    return new Response(null, { status: 416, headers });
  }
  headers.set('Content-Range', `bytes ${start}-${end}/${size}`);
  return new Response(request.method === 'HEAD' ? null : bytes.slice(start, end + 1), { status: 206, headers });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === '/how-to.mp4') return howToVideo(request, env);
    if (!url.pathname.startsWith('/api/')) return env.ASSETS.fetch(request);
    if (!env.ADMIN_PASSWORD || env.ADMIN_PASSWORD.length < 12) return json({ error: 'The admin password has not been set up yet.' }, 503);
    try {
      if (request.method === 'POST') {
        // Only this page may send changes (blocks requests forged by other websites).
        if (request.headers.get('Origin') !== url.origin || !request.headers.get('Content-Type')?.startsWith('application/json')) return json({ error: 'Not allowed.' }, 403);
        if (url.pathname === '/api/login') return await login(request, env);
        if (url.pathname === '/api/logout') return json({ ok: true }, 200, { 'Set-Cookie': cookie('', 0) });
      }
      if (request.method === 'GET' && url.pathname === '/api/security-check') return json({ sitekey: env.TURNSTILE_SITEKEY || null });
      if (!(await signedIn(request, env))) return json({ error: 'Please sign in.' }, 401);
      const route = `${request.method} ${url.pathname}`;
      if (route === 'GET /api/prices') return await loadPrices(env);
      if (route === 'POST /api/prices') return await savePrices(request, env);
      if (route === 'GET /api/changes') return await recentChanges(env);
      return json({ error: 'Not found.' }, 404);
    } catch (error) {
      console.error(error);
      return json({ error: error instanceof SyntaxError ? 'Not a valid request.' : 'Something went wrong and nothing was saved. Please try again.' }, error instanceof SyntaxError ? 400 : 500);
    }
  },
};
