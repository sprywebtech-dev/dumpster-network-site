// @ts-check
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';

// One codebase, eight websites. SITE picks the folder in src/sites/ to build: `SITE=moline npx astro build`.
// `npm run build` builds all of them, `npm run build moline` just one.
const SITE = process.env.SITE;
if (!SITE || !fs.existsSync(new URL(`./src/sites/${SITE}/site.json`, import.meta.url))) {
  throw new Error(`Set SITE to one of: ${fs.readdirSync(new URL('./src/sites/', import.meta.url)).join(', ')}`);
}
const site = JSON.parse(fs.readFileSync(new URL(`./src/sites/${SITE}/site.json`, import.meta.url), 'utf8'));

export default defineConfig({
  site: `https://${site.domain}`,
  outDir: `./dist/${SITE}`,
  cacheDir: `./node_modules/.astro/${SITE}`,
  trailingSlash: 'ignore',
  build: { format: 'directory' },
  integrations: [sitemap({ filter: (page) => !page.endsWith('/404/') })],
  vite: {
    cacheDir: `./node_modules/.vite/${SITE}`,
    resolve: { alias: { '@site': fileURLToPath(new URL(`./src/sites/${SITE}`, import.meta.url)) } },
    build: { cssTarget: ['chrome111', 'edge111', 'firefox114', 'safari16.4'] },
  },
});
