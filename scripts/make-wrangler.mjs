// Writes wrangler/<site>.jsonc for every site, so the eight settings files never drift apart.
import fs from 'node:fs';
import { sites } from './sites.mjs';
const admin = fs.readFileSync(new URL('../admin/wrangler.jsonc', import.meta.url), 'utf8');
const databaseId = admin.match(/"database_id": "([^"]*)"/)[1];
for (const site of sites) {
  fs.writeFileSync(new URL(`../wrangler/${site.key}.jsonc`, import.meta.url), `// ${site.domain}: made by scripts/make-wrangler.mjs, change it there.
{
  "name": "${site.domain.replace('.com', '')}",
  "account_id": "2db90d096d00b8ac873e13f5dce08fdc",
  "main": "../worker/site.js",
  "compatibility_date": "2026-12-24",
  "assets": {
    "directory": "../dist/${site.key}",
    "binding": "ASSETS",
    "not_found_handling": "404-page",
    "html_handling": "force-trailing-slash",
    "run_worker_first": ["/service-city/*"]
  },
  "vars": { "SITE": "${site.key}" },
  "d1_databases": [{ "binding": "DB", "database_name": "dumpster-prices", "database_id": "${databaseId}" }],
  "observability": { "enabled": true }
}
`);
}
console.log(`wrangler/: ${sites.length} files`);
