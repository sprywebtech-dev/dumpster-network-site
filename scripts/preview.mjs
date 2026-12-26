// Runs the real thing on this computer: all eight websites and the price admin, sharing one local database.
// `npm run build` first. Ctrl+C stops everything.
import { spawn, spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import { ADMIN_PORT, sites } from './sites.mjs';

process.chdir(new URL('..', import.meta.url).pathname.replace(/%20/g, ' '));
const missing = sites.filter((site) => !fs.existsSync(`dist/${site.key}/index.html`));
if (missing.length) { console.error('Run `npm run build` first.'); process.exit(1); }

// A test password, and Cloudflare's public always-pass Turnstile test keys, for this computer only (admin/.dev.vars is never committed).
if (!fs.existsSync('admin/.dev.vars')) fs.writeFileSync('admin/.dev.vars', `ADMIN_PASSWORD="local-${crypto.randomBytes(6).toString('hex')}"\nLOCAL_PREVIEW="1"\nTURNSTILE_SITEKEY="1x00000000000000000000AA"\nTURNSTILE_SECRET="1x0000000000000000000000000000000AA"\nTURNSTILE_HOSTNAMES="example.com"\n`);

const env = { ...process.env, WRANGLER_HIDE_BANNER: 'true', WRANGLER_SEND_METRICS: 'false', CI: 'true' };
const state = ['--persist-to', '.wrangler/state'];
const migrate = spawnSync('npx', ['wrangler', 'd1', 'migrations', 'apply', 'dumpster-prices', '--local', '-c', 'admin/wrangler.jsonc', ...state], { env, encoding: 'utf8' });
if (migrate.status) { console.error(migrate.stdout, migrate.stderr); process.exit(1); }

const start = (config, port, inspector) => spawn('node_modules/.bin/wrangler', ['dev', '-c', config, '--port', String(port), '--inspector-port', String(inspector), ...state, '--log-level', 'warn'], { env, stdio: ['ignore', 'inherit', 'inherit'], detached: true });
const children = [];
// Each server runs in its own process group, so stopping the group also stops the helpers it started.
const stop = () => {
  for (const child of children) try { process.kill(-child.pid, 'SIGTERM'); } catch {}
  process.exit();
};
process.on('SIGINT', stop);
process.on('SIGTERM', stop);

// One at a time: they share one local database file, which locks if several open it at the same moment.
const servers = [['admin/wrangler.jsonc', ADMIN_PORT], ...sites.map((site) => [`wrangler/${site.key}.jsonc`, site.port])];
console.log('Starting nine local servers...');
for (const [config, port] of servers) {
  children.push(start(config, port, port + 5000));
  const giveUp = Date.now() + 30_000;
  while (!(await fetch(`http://localhost:${port}/`).then((r) => r.ok, () => false))) {
    if (Date.now() > giveUp) { console.error(`Port ${port} did not start. Is another preview still running?`); stop(); }
    await new Promise((resolve) => setTimeout(resolve, 150));
  }
}

console.log(`\nPrice admin   http://localhost:${ADMIN_PORT}   (password: in admin/.dev.vars)\n`);
for (const site of sites) console.log(`${site.name.padEnd(34)} http://localhost:${site.port}`);
