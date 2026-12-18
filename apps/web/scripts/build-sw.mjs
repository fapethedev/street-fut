import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, posix, relative, resolve } from 'node:path';
import { build } from 'esbuild';

const appRoot = resolve(import.meta.dirname, '..');
const nextStaticDir = join(appRoot, '.next', 'static');
const iconsDir = join(appRoot, 'public', 'icons');
const swEntry = join(appRoot, 'src', 'sw.ts');
const swOutput = join(appRoot, 'public', 'sw.js');

function hashFile(filePath) {
  return createHash('sha256')
    .update(readFileSync(filePath))
    .digest('hex')
    .slice(0, 12);
}

function collectPrecacheEntries(rootDir, urlPrefix) {
  if (!existsSync(rootDir)) {
    return [];
  }

  const entries = [];
  const walk = (currentDir) => {
    for (const item of readdirSync(currentDir)) {
      const fullPath = join(currentDir, item);
      const stat = statSync(fullPath);
      if (stat.isDirectory()) {
        walk(fullPath);
      } else if (
        stat.isFile() &&
        !item.endsWith('.map') &&
        !item.endsWith('.nft.json')
      ) {
        const rel = relative(rootDir, fullPath).split('\\').join('/');
        entries.push({
          url: posix.join(urlPrefix, rel),
          revision: hashFile(fullPath),
        });
      }
    }
  };

  walk(rootDir);
  return entries;
}

const buildIdPath = join(appRoot, '.next', 'BUILD_ID');
const buildRevision = existsSync(buildIdPath)
  ? readFileSync(buildIdPath, 'utf8').trim()
  : Date.now().toString(36);

const precacheEntries = [
  { url: '/manifest.webmanifest', revision: buildRevision },
  ...collectPrecacheEntries(iconsDir, '/icons'),
  ...collectPrecacheEntries(nextStaticDir, '/_next/static'),
];

await build({
  entryPoints: [swEntry],
  outfile: swOutput,
  bundle: true,
  format: 'iife',
  target: 'es2022',
  minify: process.env.NODE_ENV === 'production',
  sourcemap: false,
  define: {
    'process.env.NODE_ENV': JSON.stringify(
      process.env.NODE_ENV ?? 'production',
    ),
    __STREET_FUT_SW_MANIFEST__: JSON.stringify(precacheEntries),
  },
});

console.log(
  `Serwist service worker built at ${swOutput} (${precacheEntries.length} precache entries)`,
);
