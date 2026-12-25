// Writes admin/catalog.json (the sites and cities the admin shows) from src/sites/. Run it after adding or
// renaming a city page. `--seed` also writes migrations/0002_starting_prices.sql (done once, at the start).
import fs from 'node:fs';
import { sites } from './sites.mjs';

const root = new URL('../', import.meta.url);
const catalog = [];
const rows = [];
for (const site of sites) {
  const prices = JSON.parse(fs.readFileSync(new URL(`src/sites/${site.key}/prices.json`, root), 'utf8'));
  catalog.push({
    key: site.key,
    name: site.name,
    domain: site.domain,
    port: site.port,
    waste: Boolean(site.waste),
    cities: Object.entries(prices).map(([slug, city]) => ({ slug, label: city.label })),
  });
  for (const [slug, city] of Object.entries(prices)) {
    for (const [field, value] of Object.entries(city.values)) rows.push([site.key, slug, field, value]);
  }
}
fs.writeFileSync(new URL('admin/catalog.json', root), JSON.stringify(catalog, null, 1) + '\n');
console.log(`admin/catalog.json: ${catalog.length} sites, ${catalog.reduce((n, s) => n + s.cities.length, 0)} cities`);

if (process.argv.includes('--seed')) {
  const quote = (value) => `'${value.replace(/'/g, "''")}'`;
  let sql = '-- Prices copied from the WordPress sites on 2026-12-25.\n';
  for (let i = 0; i < rows.length; i += 200) {
    const values = rows.slice(i, i + 200).map((row) => `(${row.map(quote).join(',')})`);
    sql += `INSERT OR IGNORE INTO prices (site, city, field, value) VALUES\n${values.join(',\n')};\n`;
  }
  fs.writeFileSync(new URL('migrations/0002_starting_prices.sql', root), sql);
  console.log(`migrations/0002_starting_prices.sql: ${rows.length} prices`);
}
