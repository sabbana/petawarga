import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import manifest from '../src/app/manifest';

describe('PWA manifest and privacy-safe service worker policy (PW-10)', () => {
  it('exposes installable standalone manifest metadata and icons', () => {
    const m = manifest();
    expect(m.short_name).toBe('PetaWarga');
    expect(m.display).toBe('standalone');
    expect(m.start_url).toBe('/workspaces');
    expect(m.icons?.length).toBeGreaterThanOrEqual(2);
  });

  it('strictly caches only static shell allowlist and bypasses /api/ and personal data', () => {
    const swSource = readFileSync(resolve(process.cwd(), 'public/sw.js'), 'utf8');
    expect(swSource).toContain("if (url.pathname.startsWith('/api/')) return;");
    expect(swSource).toContain('if (url.search.length > 0) return;');
    expect(swSource).toContain('if (!STATIC_ALLOWLIST.has(url.pathname)) return;');
    expect(swSource).toContain("if (req.method !== 'GET') return;");

    const allowlistMatch = swSource.match(/STATIC_ALLOWLIST = new Set\(\[([\s\S]*?)\]\)/);
    expect(allowlistMatch).not.toBeNull();
    const entries = Array.from(allowlistMatch![1]!.matchAll(/'([^']+)'/g)).map((m) => m[1]!);
    expect(entries).toEqual([
      '/manifest.webmanifest',
      '/icons/icon-192.svg',
      '/icons/icon-512.svg',
    ]);
    for (const entry of entries) {
      expect(entry.startsWith('/api/')).toBe(false);
      expect(entry.startsWith('/workspaces')).toBe(false);
      expect(entry).not.toContain('photo');
      expect(entry).not.toContain('note');
    }
  });
});
