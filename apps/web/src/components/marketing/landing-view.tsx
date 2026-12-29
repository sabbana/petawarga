'use client';

import {
  AlertTriangle,
  ArrowRight,
  Lock,
  Map,
  MapPinned,
  ShieldCheck,
  Users,
} from 'lucide-react';
import Link from 'next/link';
import { useRef, useState } from 'react';
import { useI18n } from '@/lib/i18n';
import PublicHeader from './public-header';
import VillageSceneCard, { type SceneMode } from './village-scene-card';

export default function LandingView() {
  const { t } = useI18n();
  const [sceneMode, setSceneMode] = useState<SceneMode>('incidents');
  const sceneRef = useRef<HTMLDivElement | null>(null);

  const features = [
    {
      icon: AlertTriangle,
      title: t('featIncidentTitle'),
      body: t('featIncidentBody'),
      tone: 'danger' as const,
    },
    {
      icon: MapPinned,
      title: t('featMapTitle'),
      body: t('featMapBody'),
      tone: 'accent' as const,
    },
    {
      icon: Users,
      title: t('featFamilyTitle'),
      body: t('featFamilyBody'),
      tone: 'accent' as const,
    },
    {
      icon: ShieldCheck,
      title: t('featCareTitle'),
      body: t('featCareBody'),
      tone: 'accent' as const,
    },
  ];

  function handleSelectScene(next: SceneMode): void {
    setSceneMode(next);
    sceneRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  return (
    <div className="min-h-screen bg-background px-0 py-0 sm:px-4 sm:py-6">
      <div className="mx-auto max-w-6xl overflow-hidden bg-surface sm:rounded-[24px] sm:border sm:border-border sm:shadow-sm">
        <PublicHeader rightHref="/login" rightLabel={t('loginBtn')} showArrow />

        <main>
          <section className="grid grid-cols-1 items-center gap-8 px-4 py-8 sm:px-8 sm:py-12 lg:grid-cols-[minmax(0,0.92fr)_minmax(0,1.08fr)] lg:gap-12">
            <div className="min-w-0">
              <p className="inline-flex items-center gap-2.5 text-[13px] font-medium text-muted-foreground">
                <span className="inline-block h-[1.5px] w-7 bg-border" aria-hidden="true" />
                {t('landingEyebrow')}
              </p>
              <h1 className="mt-4 text-[34px] leading-[1.08] font-bold tracking-[-0.03em] text-foreground sm:text-[46px]">
                {t('landingTitleLine1')}
                <br />
                <span className="text-accent">{t('landingTitleLine2')}</span>
              </h1>
              <p className="mt-5 max-w-md text-[15px] leading-[1.65] text-muted-foreground">
                {t('landingBody')}
              </p>

              <div className="mt-7 flex flex-wrap gap-3">
                <Link
                  href="/register"
                  className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-[12px] bg-primary px-6 text-[14px] font-semibold text-primary-foreground shadow-sm transition-opacity hover:opacity-90"
                >
                  <span>{t('landingCtaPrimary')}</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
                <button
                  type="button"
                  onClick={() => handleSelectScene('plan')}
                  className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-[12px] border border-border bg-surface px-5 text-[14px] font-semibold text-foreground transition-colors hover:bg-accent-surface"
                >
                  <Map className="h-4 w-4 text-accent" aria-hidden="true" />
                  <span>{t('landingCtaSecondary')}</span>
                </button>
              </div>

              <p className="mt-6 flex items-center gap-2 text-[13px] text-muted-foreground">
                <ShieldCheck className="h-4 w-4 shrink-0 text-accent" aria-hidden="true" />
                <span>
                  {t('landingPrivacyPrefix')}{' '}
                  <Link href="/privacy" className="font-medium text-accent hover:underline">
                    {t('landingPrivacyLink')}
                  </Link>
                </span>
              </p>
            </div>

            <div ref={sceneRef} className="min-w-0">
              <VillageSceneCard mode={sceneMode} onModeChange={setSceneMode} />
            </div>
          </section>

          <section
            id="cara-kerja"
            aria-label={t('howItWorks')}
            className="grid gap-6 border-t border-border bg-surface px-5 py-7 sm:grid-cols-2 sm:px-8 lg:grid-cols-4"
          >
            {features.map((feature) => {
              const Icon = feature.icon;
              return (
                <div key={feature.title} className="flex items-start gap-3.5">
                  <span
                    className={`inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-[12px] ${
                      feature.tone === 'danger'
                        ? 'bg-destructive-surface text-destructive'
                        : 'bg-accent-surface text-accent'
                    }`}
                  >
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <h2 className="text-[14px] font-semibold text-foreground">{feature.title}</h2>
                    <p className="mt-1 text-[13px] leading-relaxed text-muted-foreground">
                      {feature.body}
                    </p>
                  </div>
                </div>
              );
            })}
          </section>

          <section
            aria-label={t('landingLayersTitle')}
            className="border-t border-border bg-background/60 px-5 py-8 sm:px-8"
          >
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div className="max-w-2xl">
                <h2 className="text-[18px] font-semibold tracking-tight text-foreground sm:text-[20px]">
                  {t('landingLayersTitle')}
                </h2>
                <p className="mt-1 text-[13px] leading-relaxed text-muted-foreground">
                  {t('landingLayersSubtitle')}
                </p>
              </div>
              <button
                type="button"
                onClick={() => handleSelectScene('incidents')}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-[10px] border border-destructive/30 bg-destructive-surface px-3.5 text-[12px] font-semibold text-destructive transition-opacity hover:opacity-90"
              >
                <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{t('landingTryIncidentBtn')}</span>
              </button>
            </div>

            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              <div className="rounded-[14px] border border-border bg-surface p-4 sm:p-5">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-destructive-surface px-2.5 py-1 text-[11px] font-semibold text-destructive">
                  <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                  {t('landingLayerPublicBadge')}
                </span>
                <h3 className="mt-3 text-[15px] font-semibold text-foreground">
                  {t('landingLayerPublicTitle')}
                </h3>
                <p className="mt-1.5 text-[13px] leading-relaxed text-muted-foreground">
                  {t('landingLayerPublicDesc')}
                </p>
              </div>

              <div className="rounded-[14px] border border-border bg-surface p-4 sm:p-5">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-accent-surface px-2.5 py-1 text-[11px] font-semibold text-accent">
                  <Lock className="h-3 w-3" aria-hidden="true" />
                  {t('landingLayerPrivateBadge')}
                </span>
                <h3 className="mt-3 text-[15px] font-semibold text-foreground">
                  {t('landingLayerPrivateTitle')}
                </h3>
                <p className="mt-1.5 text-[13px] leading-relaxed text-muted-foreground">
                  {t('landingLayerPrivateDesc')}
                </p>
              </div>
            </div>
          </section>
        </main>
      </div>
    </div>
  );
}
