'use client';

import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import {
  type ColorMode,
  type ColorThemeId,
  MODE_STORAGE_KEY,
  parseColorMode,
  parseColorTheme,
  THEME_STORAGE_KEY,
} from '@/lib/preferences';

interface PreferencesContextValue {
  colorTheme: ColorThemeId;
  colorMode: ColorMode;
  setColorTheme: (next: ColorThemeId) => void;
  setColorMode: (next: ColorMode) => void;
}

const PreferencesContext = createContext<PreferencesContextValue>({
  colorTheme: 'forest',
  colorMode: 'system',
  setColorTheme: () => undefined,
  setColorMode: () => undefined,
});

function applyDomPreferences(theme: ColorThemeId, mode: ColorMode): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  if (theme === 'forest') {
    root.removeAttribute('data-palette');
  } else {
    root.setAttribute('data-palette', theme);
  }
  if (mode === 'system') {
    root.removeAttribute('data-theme');
  } else {
    root.setAttribute('data-theme', mode);
  }
}

export function PreferencesProvider({ children }: { children: ReactNode }) {
  const [colorTheme, setColorThemeState] = useState<ColorThemeId>('forest');
  const [colorMode, setColorModeState] = useState<ColorMode>('system');

  useEffect(() => {
    try {
      const savedTheme = parseColorTheme(window.localStorage.getItem(THEME_STORAGE_KEY));
      const savedMode = parseColorMode(window.localStorage.getItem(MODE_STORAGE_KEY));
      setColorThemeState(savedTheme);
      setColorModeState(savedMode);
      applyDomPreferences(savedTheme, savedMode);
    } catch {
      // Ignore storage access errors in restricted browsing modes.
    }
  }, []);

  const setColorTheme = useCallback(
    (next: ColorThemeId): void => {
      setColorThemeState(next);
      applyDomPreferences(next, colorMode);
      try {
        window.localStorage.setItem(THEME_STORAGE_KEY, next);
      } catch {
        // Ignore storage access errors.
      }
    },
    [colorMode],
  );

  const setColorMode = useCallback(
    (next: ColorMode): void => {
      setColorModeState(next);
      applyDomPreferences(colorTheme, next);
      try {
        window.localStorage.setItem(MODE_STORAGE_KEY, next);
      } catch {
        // Ignore storage access errors.
      }
    },
    [colorTheme],
  );

  const value = useMemo<PreferencesContextValue>(
    () => ({ colorTheme, colorMode, setColorTheme, setColorMode }),
    [colorTheme, colorMode, setColorTheme, setColorMode],
  );

  return <PreferencesContext.Provider value={value}>{children}</PreferencesContext.Provider>;
}

export function usePreferences(): PreferencesContextValue {
  return useContext(PreferencesContext);
}
