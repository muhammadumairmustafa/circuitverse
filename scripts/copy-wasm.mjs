import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const src = path.join(root, 'target', 'wasm32-unknown-unknown', 'release', 'circuit_wasm.wasm');
const destDir = path.join(root, 'apps', 'web', 'public', 'wasm');
const dest = path.join(destDir, 'circuit_wasm.wasm');

if (!fs.existsSync(src)) {
  console.error(`WASM binary not found at ${src}`);
  process.exit(1);
}

fs.mkdirSync(destDir, { recursive: true });
fs.copyFileSync(src, dest);
console.log(`Copied ${src} -> ${dest} (${fs.statSync(dest).size} bytes)`);
