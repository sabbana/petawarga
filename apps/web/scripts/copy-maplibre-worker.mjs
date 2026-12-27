import { copyFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const currentDir = dirname(fileURLToPath(import.meta.url));
const webRoot = resolve(currentDir, '..');
const source = resolve(webRoot, 'node_modules/maplibre-gl/dist/maplibre-gl-worker.mjs');
const targetDir = resolve(webRoot, 'public');
const target = resolve(targetDir, 'maplibre-gl-worker.mjs');

mkdirSync(targetDir, { recursive: true });
copyFileSync(source, target);
