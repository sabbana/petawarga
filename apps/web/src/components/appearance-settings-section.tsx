'use client';

import { Globe, Monitor, Moon, Palette, Sun } from 'lucide-react';
import { usePreferences } from '@/components/preferences-provider';
import { useI18n } from '@/lib/i18n';
import {
  APP_THEMES,
  type AppLocale,
  type ColorMode,
  getThemeDefinition,
} from '@/lib/preferences';

export default function AppearanceSettingsSection() {
  const { colorTheme, colorMode, setColorTheme, setColorMode } = usePreferences();
  const { locale, setLocale, t } = useI18n();
  const activeTheme = getThemeDefinition(colorTheme);

  const modeOptions: Array<{ value: ColorMode; label: string; icon: typeof Sun }> = [
    { value: 'system', label: t('modeSystem'), icon: Monitor },
    { value: 'light', label: t('modeLight'), icon: Sun },
    { value: 'dark', label: t('modeDark'), icon: Moon },
  ];

  const langOptions: Array<{ value: AppLocale; label: string; short: string }> = [
    { value: 'id', label: t('langId'), short: 'ID' },
    { value: 'en', label: t('langEn'), short: 'EN' },
  ];

  return (
    <section className="space-y-4 rounded-[10px] border border-border bg-surface p-4 sm:p-5">
      <div>
        <h2 className="flex items-center gap-2 text-[14px] font-semibold text-foreground">
          <Palette className="h-4 w-4 text-accent" aria-hidden="true" />
          {t('appearanceTitle')}
        </h2>
        <p className="mt-1 text-[13px] text-muted-foreground">{t('appearanceSubtitle')}</p>
      </div>

      {/* Language + Display Mode row */}
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <p className="flex items-center gap-1.5 text-[12px] font-medium text-muted-foreground">
            <Globe className="h-3.5 w-3.5" aria-hidden="true" />
            {t('languageLabel')}
          </p>
          <div
            role="radiogroup"
            aria-label={t('languageLabel')}
            className="grid grid-cols-2 gap-1.5 rounded-[10px] border border-border bg-background p-1"
          >
            {langOptions.map((opt) => {
              const selected = locale === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  onClick={() => setLocale(opt.value)}
                  className={`min-h-[38px] rounded-[8px] px-2.5 text-[12px] transition-colors ${
                    selected
                      ? 'bg-surface font-semibold text-foreground shadow-sm ring-1 ring-border'
                      : 'font-medium text-muted-foreground hover:text-foreground'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="space-y-1.5">
          <p className="text-[12px] font-medium text-muted-foreground">{t('displayModeLabel')}</p>
          <div
            role="radiogroup"
            aria-label={t('displayModeLabel')}
            className="grid grid-cols-3 gap-1.5 rounded-[10px] border border-border bg-background p-1"
          >
            {modeOptions.map((opt) => {
              const Icon = opt.icon;
              const selected = colorMode === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  onClick={() => setColorMode(opt.value)}
                  className={`inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-[8px] px-2 text-[12px] transition-colors ${
                    selected
                      ? 'bg-surface font-semibold text-foreground shadow-sm ring-1 ring-border'
                      : 'font-medium text-muted-foreground hover:text-foreground'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>{opt.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Application color theme radio list (matches PO visual reference) */}
      <div className="space-y-2 border-t border-border pt-3">
        <p className="text-[12px] font-medium text-muted-foreground">{t('colorThemeLabel')}</p>
        <div role="radiogroup" aria-label={t('colorThemeLabel')} className="space-y-2">
          {APP_THEMES.map((theme) => {
            const selected = colorTheme === theme.id;
            return (
              <button
                key={theme.id}
                type="button"
                role="radio"
                aria-checked={selected}
                onClick={() => setColorTheme(theme.id)}
                className={`flex w-full items-center justify-between gap-3 rounded-[10px] border px-3.5 py-2.5 text-left transition-colors ${
                  selected
                    ? 'border-accent/60 bg-accent-surface/65 ring-2 ring-focus-ring/25'
                    : 'border-border bg-background/60 hover:border-accent/35 hover:bg-background'
                }`}
              >
                <div className="flex min-w-0 items-start gap-3">
                  <span
                    aria-hidden="true"
                    className={`mt-1 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border ${
                      selected ? 'border-foreground' : 'border-muted-foreground/60'
                    }`}
                  >
                    {selected && <span className="h-2 w-2 rounded-full bg-foreground" />}
                  </span>
                  <div className="min-w-0">
                    <p className="text-[13px] font-semibold text-foreground">{theme.name}</p>
                    <p className="text-[12px] text-muted-foreground">{theme.description[locale]}</p>
                  </div>
                </div>
                <span className="flex shrink-0 items-center gap-1" aria-hidden="true">
                  <span
                    className="h-4 w-4 rounded-full border border-black/10"
                    style={{ backgroundColor: theme.swatches.primary }}
                  />
                  <span
                    className="h-4 w-4 rounded-full border border-black/10"
                    style={{ backgroundColor: theme.swatches.accent }}
                  />
                  <span
                    className="h-4 w-4 rounded-full border border-black/10"
                    style={{ backgroundColor: theme.swatches.background }}
                  />
                  <span
                    className="h-4 w-4 rounded-full border border-black/10"
                    style={{ backgroundColor: theme.swatches.foreground }}
                  />
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Selected theme swatch preview */}
      <div className="border-t border-border pt-3">
        <p className="mb-2 text-[13px] font-semibold text-foreground">{activeTheme.name}</p>
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          {(
            [
              ['swatchPrimary', activeTheme.swatches.primary],
              ['swatchAccent', activeTheme.swatches.accent],
              ['swatchBackground', activeTheme.swatches.background],
              ['swatchForeground', activeTheme.swatches.foreground],
            ] as const
          ).map(([labelKey, hex]) => (
            <div key={labelKey} className="space-y-1">
              <div
                className="h-10 rounded-[8px] border border-border"
                style={{ backgroundColor: hex }}
                aria-hidden="true"
              />
              <p className="text-[12px] font-medium text-foreground">{t(labelKey)}</p>
              <p className="font-mono text-[11px] text-muted-foreground">{hex}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
