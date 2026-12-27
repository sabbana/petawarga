import { describe, expect, it } from 'vitest';
import {
  APP_THEMES,
  getThemeDefinition,
  parseColorMode,
  parseColorTheme,
  parseLocale,
} from '../src/lib/preferences';

describe('theme, display mode & locale preferences', () => {
  it('exposes the 5 approved palettes with valid hex swatches and ID/EN descriptions', () => {
    expect(APP_THEMES.map((t) => t.id)).toEqual(['forest', 'ocean', 'midnight', 'clay', 'olive']);
    for (const theme of APP_THEMES) {
      expect(theme.description.id.length).toBeGreaterThan(5);
      expect(theme.description.en.length).toBeGreaterThan(5);
      for (const hex of Object.values(theme.swatches)) {
        expect(hex).toMatch(/^#[0-9A-F]{6}$/i);
      }
    }
    expect(getThemeDefinition('olive').swatches.primary).toBe('#53683F');
  });

  it('safely falls back on invalid or missing storage values', () => {
    expect(parseColorTheme('ocean')).toBe('ocean');
    expect(parseColorTheme('invalid')).toBe('forest');
    expect(parseColorTheme(null)).toBe('forest');

    expect(parseColorMode('dark')).toBe('dark');
    expect(parseColorMode('light')).toBe('light');
    expect(parseColorMode('neon')).toBe('system');

    expect(parseLocale('en')).toBe('en');
    expect(parseLocale('id')).toBe('id');
    expect(parseLocale('fr')).toBe('id');
  });
});
