// `npm run dev moline`: live-reloading preview of one site while editing (shows the starting prices).
import { spawn } from 'node:child_process';
import { sites } from './sites.mjs';
const key = process.argv[2] ?? 'bettendorf';
const site = sites.find((s) => s.key === key);
if (!site) throw new Error(`Unknown site "${key}". Use one of: ${sites.map((s) => s.key).join(', ')}`);
spawn('npx', ['astro', 'dev', '--port', '4321'], { env: { ...process.env, SITE: key }, stdio: 'inherit' });
