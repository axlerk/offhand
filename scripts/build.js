// Copies app/ to dist/, stamps the service worker with a content version and
// the list of files to precache. No dependencies.
import { createHash } from 'node:crypto';
import { cpSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const src = join(root, 'app');
const out = join(root, 'dist');

function walk(dir) {
  const files = [];
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) files.push(...walk(full));
    else if (name !== '.DS_Store') files.push(full);
  }
  return files;
}

rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
cpSync(src, out, { recursive: true, filter: (from) => !from.endsWith('.DS_Store') });

const files = walk(out).map((f) => relative(out, f).split(sep).join('/')).sort();
const hash = createHash('sha256');
for (const f of files) {
  hash.update(f + '\0');
  hash.update(readFileSync(join(out, f)));
  hash.update('\0');
}
const version = hash.digest('hex').slice(0, 12);

const assets = files
  .filter((f) => f !== 'sw.js' && f !== '_headers')
  .map((f) => (f === 'index.html' ? './' : f));
const swPath = join(out, 'sw.js');
const sw = readFileSync(swPath, 'utf8')
  .replaceAll('__VERSION__', version)
  .replaceAll('__ASSETS__', JSON.stringify(assets));
writeFileSync(swPath, sw);

console.log('version ' + version + ', ' + files.length + ' files (' + assets.length + ' precached)');
