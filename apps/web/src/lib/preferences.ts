export type ColorThemeId = 'forest' | 'ocean' | 'midnight' | 'clay' | 'olive';
export type ColorMode = 'system' | 'light' | 'dark';
export type AppLocale = 'id' | 'en';

export const THEME_STORAGE_KEY = 'pw_color_theme';
export const MODE_STORAGE_KEY = 'pw_color_mode';
export const LOCALE_STORAGE_KEY = 'pw_locale';

export interface AppThemeDefinition {
  id: ColorThemeId;
  name: string;
  description: Record<AppLocale, string>;
  swatches: {
    primary: string;
    accent: string;
    background: string;
    foreground: string;
  };
}

export const APP_THEMES: AppThemeDefinition[] = [
  {
    id: 'forest',
    name: 'Forest Green',
    description: {
      id: 'Natural, ramah, dan harmonis.',
      en: 'Natural, friendly, and harmonious.',
    },
    swatches: {
      primary: '#176448',
      accent: '#E7F3EB',
      background: '#F7F9F8',
      foreground: '#172E26',
    },
  },
  {
    id: 'ocean',
    name: 'Ocean Teal',
    description: {
      id: 'Modern, profesional, dan geospasial.',
      en: 'Modern, professional, and geospatial.',
    },
    swatches: {
      primary: '#0F6B7A',
      accent: '#E2F1F3',
      background: '#F5F9FA',
      foreground: '#122F36',
    },
  },
  {
    id: 'midnight',
    name: 'Midnight Blue',
    description: {
      id: 'Premium, tepercaya, dan enterprise.',
      en: 'Premium, trustworthy, and enterprise.',
    },
    swatches: {
      primary: '#24477A',
      accent: '#E6ECF5',
      background: '#F6F8FB',
      foreground: '#162338',
    },
  },
  {
    id: 'clay',
    name: 'Nusantara Clay',
    description: {
      id: 'Hangat, humanis, dan bernuansa lokal.',
      en: 'Warm, human, and locally inspired.',
    },
    swatches: {
      primary: '#8C4B32',
      accent: '#F4E8E2',
      background: '#FAF6F3',
      foreground: '#33211B',
    },
  },
  {
    id: 'olive',
    name: 'Olive & Sand',
    description: {
      id: 'Organik, tenang, dan dekat dengan pedesaan.',
      en: 'Organic, calm, and close to nature.',
    },
    swatches: {
      primary: '#53683F',
      accent: '#E9EEDF',
      background: '#F8F7F0',
      foreground: '#2D3928',
    },
  },
];

const VALID_THEMES = new Set<ColorThemeId>(APP_THEMES.map((t) => t.id));
const VALID_MODES = new Set<ColorMode>(['system', 'light', 'dark']);
const VALID_LOCALES = new Set<AppLocale>(['id', 'en']);

export function parseColorTheme(raw: string | null | undefined): ColorThemeId {
  return raw && VALID_THEMES.has(raw as ColorThemeId) ? (raw as ColorThemeId) : 'forest';
}

export function parseColorMode(raw: string | null | undefined): ColorMode {
  return raw && VALID_MODES.has(raw as ColorMode) ? (raw as ColorMode) : 'system';
}

export function parseLocale(raw: string | null | undefined): AppLocale {
  return raw && VALID_LOCALES.has(raw as AppLocale) ? (raw as AppLocale) : 'id';
}

export function getThemeDefinition(id: ColorThemeId): AppThemeDefinition {
  return APP_THEMES.find((t) => t.id === id) ?? APP_THEMES[0]!;
}
