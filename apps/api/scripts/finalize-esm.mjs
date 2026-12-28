import { existsSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';

const distDir = resolve(process.cwd(), 'dist-esm');

function walk(dir) {
  const results = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) {
      results.push(...walk(full));
    } else if (full.endsWith('.js')) {
      results.push(full);
    }
  }
  return results;
}

function fixSpecifier(fileDir, specifier) {
  if (!specifier.startsWith('./') && !specifier.startsWith('../')) return specifier;
  if (
    specifier.endsWith('.mjs') ||
    specifier.endsWith('.cjs') ||
    specifier.endsWith('.json')
  ) {
    return specifier;
  }
  const clean = specifier.endsWith('.js') ? specifier.slice(0, -3) : specifier;
  const target = resolve(fileDir, clean);
  if (existsSync(`${target}.js`) || existsSync(`${target}.mjs`)) return `${clean}.mjs`;
  if (
    existsSync(target) &&
    statSync(target).isDirectory() &&
    (existsSync(join(target, 'index.js')) || existsSync(join(target, 'index.mjs')))
  ) {
    return `${clean}/index.mjs`;
  }
  return `${clean}.mjs`;
}

// Rename every compiled .js -> .mjs so Node & Vercel ALWAYS parse dist-esm as native ESM
// even if parent package.json declares "type": "commonjs" (no reliance on nested package.json).
const jsFiles = walk(distDir);
const staticImportRe = /((?:import|export)\s+(?:[\s\S]*?\s+from\s+)?['"])(\.\.?\/[^'"]+)(['"])/g;
const dynamicImportRe = /(import\(\s*['"])(\.\.?\/[^'"]+)(['"]\s*\))/g;

for (const file of jsFiles) {
  const fileDir = dirname(file);
  const src = readFileSync(file, 'utf8');
  const next = src
    .replace(staticImportRe, (_m, pre, spec, post) => `${pre}${fixSpecifier(fileDir, spec)}${post}`)
    .replace(dynamicImportRe, (_m, pre, spec, post) => `${pre}${fixSpecifier(fileDir, spec)}${post}`);
  writeFileSync(file.replace(/\.js$/, '.mjs'), next, 'utf8');
  rmSync(file);
}

// Clean up any stale nested package.json if present from older runs.
const stalePkg = join(distDir, 'package.json');
if (existsSync(stalePkg)) {
  rmSync(stalePkg);
}

// Also remove empty .js.map mismatch? Keep source maps optional; only rename was needed.
const mjsCheck = join(distDir, 'serverless.mjs');
if (!existsSync(mjsCheck)) {
  throw new Error('finalize-esm: missing dist-esm/serverless.mjs');
}
console.log(`finalized dist-esm: converted ${jsFiles.length} files to .mjs`);
