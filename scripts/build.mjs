// Builds the websites into dist/<site>/. `npm run build` = all of them, `npm run build moline silvis` = only those.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { sites } from './sites.mjs';

process.chdir(fileURLToPath(new URL('..', import.meta.url)));
const wanted = process.argv.slice(2);
const unknown = wanted.filter((key) => !sites.some((site) => site.key === key));
if (unknown.length) throw new Error(`Unknown site: ${unknown.join(', ')}`);
const list = sites.filter((site) => !wanted.length || wanted.includes(site.key));

const build = ({ key }) =>
  new Promise((resolve) => {
    let log = '';
    const child = spawn('npx', ['astro', 'build'], { env: { ...process.env, SITE: key } });
    child.stdout.on('data', (d) => (log += d));
    child.stderr.on('data', (d) => (log += d));
    child.on('close', (code) => {
      console.log(code ? `✗ ${key}\n${log}` : `✓ ${key}  ${log.match(/\d+ page\(s\) built[^\n]*/)?.[0] ?? ''}`);
      resolve(code);
    });
  });

/** Photos in posts that Astro could not link up; without this check they would silently show as broken. */
const brokenPhotos = ({ key }) =>
  fs.readdirSync(`dist/${key}`, { recursive: true }).filter((file) => file.endsWith('.html') && fs.readFileSync(`dist/${key}/${file}`, 'utf8').includes('__ASTRO_IMAGE_'));

// One at a time: builds share the .astro/ folder and would overwrite each other's list of post photos.
let failed = 0;
for (const site of list) {
  fs.rmSync(`node_modules/.astro/${site.key}/data-store.json`, { force: true });
  if (await build(site)) { failed++; continue; }
  const broken = brokenPhotos(site);
  if (broken.length) { failed++; console.log(`✗ ${site.key}: broken photo in ${broken.join(', ')}`); }
}
process.exit(failed ? 1 : 0);
