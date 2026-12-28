import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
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
  if (specifier.endsWith('.js') || specifier.endsWith('.mjs') || specifier.endsWith('.cjs') || specifier.endsWith('.json')) {
    return specifier;
  }
  const target = resolve(fileDir, specifier);
  if (existsSync(`${target}.js`)) return `${specifier}.js`;
  if (existsSync(target) && statSync(target).isDirectory() && existsSync(join(target, 'index.js'))) {
    return `${specifier}/index.js`;
  }
  return `${specifier}.js`;
}

// Mark dist-esm as native ESM so Node & Vercel load NestJS 12 without CJS require(esm).
writeFileSync(join(distDir, 'package.json'), JSON.stringify({ type: 'module' }, null, 2) + '\n');

const staticImportRe = /((?:import|export)\s+(?:[\s\S]*?\s+from\s+)?['"])(\.\.?\/[^'"]+)(['"])/g;
const dynamicImportRe = /(import\(\s*['"])(\.\.?\/[^'"]+)(['"]\s*\))/g;

let patchedFiles = 0;
for (const file of walk(distDir)) {
  const fileDir = dirname(file);
  const src = readFileSync(file, 'utf8');
  const next = src
    .replace(staticImportRe, (_m, pre, spec, post) => `${pre}${fixSpecifier(fileDir, spec)}${post}`)
    .replace(dynamicImportRe, (_m, pre, spec, post) => `${pre}${fixSpecifier(fileDir, spec)}${post}`);
  if (next !== src) {
    writeFileSync(file, next, 'utf8');
    patchedFiles += 1;
  }
}

console.log(`finalized dist-esm: patched ${patchedFiles} files`);
