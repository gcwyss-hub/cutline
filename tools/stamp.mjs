// Writes the file list, with hashes, into sw.js. Run before every push; `--check` only verifies.
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
const root = new URL('..', import.meta.url).pathname.replace(/%20/g, ' ');
const SKIP = new Set(['test', 'tools', 'node_modules', 'sw.js', 'package.json', 'README.md', 'LICENSE']);
const walk = (dir = '') => readdirSync(join(root, dir), { withFileTypes: true }).filter(f => !f.name.startsWith('.') && !SKIP.has(f.name))
  .flatMap(f => f.isDirectory() ? walk(join(dir, f.name)) : join(dir, f.name)).sort();
const hash = b => createHash('sha256').update(b).digest('hex').slice(0, 16);
const files = Object.fromEntries(walk().map(p => [p, hash(readFileSync(join(root, p)))]));
const before = readFileSync(join(root, 'sw.js'), 'utf8');
const after = before.replace(/^const FILES = .*$/m, `const FILES = ${JSON.stringify(files)};`).replace(/^const VERSION = .*$/m, `const VERSION = '${hash(JSON.stringify(files))}'; /*version*/`);
if (process.argv.includes('--check')) { if (after !== before) { console.error('sw.js is out of date: run node tools/stamp.mjs'); process.exit(1); } }
else writeFileSync(join(root, 'sw.js'), after);
console.log(`${Object.keys(files).length} files stamped`);
