import { cpSync, existsSync, mkdirSync, rmSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const outDir = path.join(rootDir, 'www');

const WEB_ASSETS = [
  'index.html',
  'styles.css',
  'native-bridge.js',
  'skills.js',
  'app.js',
  'sw.js',
  'manifest.webmanifest',
  'icons',
];

rmSync(outDir, { recursive: true, force: true });
mkdirSync(outDir, { recursive: true });

for (const item of WEB_ASSETS) {
  const src = path.join(rootDir, item);
  const dst = path.join(outDir, item);
  if (!existsSync(src)) {
    throw new Error(`Missing required web asset: ${item}`);
  }
  cpSync(src, dst, { recursive: true });
}

console.log(`Synced ${WEB_ASSETS.length} web assets -> www/`);
