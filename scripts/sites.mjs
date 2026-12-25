// The websites, in the order they are listed in the price admin, with their local preview ports.
import fs from 'node:fs';
const order = ['bettendorf', 'davenport', 'rockisland', 'moline', 'eldridge', 'silvis', 'milan', 'walcott'];
export const ADMIN_PORT = 4500;
export const sites = order.map((key, i) => ({
  ...JSON.parse(fs.readFileSync(new URL(`../src/sites/${key}/site.json`, import.meta.url), 'utf8')),
  port: 4501 + i,
}));
