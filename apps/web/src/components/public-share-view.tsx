'use client';

import type { OperationalStatus, PublicSharedPointDto } from '@petawarga/contracts';
import type { Map as MapLibreMap } from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import {
  ChevronLeft,
  ChevronRight,
  Clock,
  ExternalLink,
  FileText,
  Images,
  MapPin,
  Maximize2,
  ShieldCheck,
  Store,
  X,
} from 'lucide-react';
import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AsyncState } from '@/components/ui/async-state';
import { StatusBadge, type BadgeTone } from '@/components/ui/badge';
import { BrandLogo } from '@/components/ui/brand-logo';
import { ApiClientError, getPublicSharedPoint } from '@/lib/api-client';
import { useI18n } from '@/lib/i18n';
import { formatClassification, formatOperationalStatus } from '@/lib/labels';
import { BUILDING_TYPE_COLORS } from '@/lib/map-markers';
import { buildGoogleMapsUrl } from '@/lib/public-share';

const OPENFREEMAP_STYLE = 'https://tiles.openfreemap.org/styles/liberty';

function operationalStatusTone(status: OperationalStatus): BadgeTone {
  if (status === 'ACTIVE') return 'success';
  if (status === 'TEMPORARILY_CLOSED' || status === 'UNDER_RENOVATION') return 'warning';
  return 'unknown';
}

function MiniPublicMap({ point }: { point: PublicSharedPointDto }) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const { locale } = useI18n();
  const isEn = locale === 'en';
  const [fallback, setFallback] = useState(false);

  useEffect(() => {
    if (!containerRef.current) return;
    let cancelled = false;
    let map: MapLibreMap | null = null;

    async function init(): Promise<void> {
      try {
        const canvas = document.createElement('canvas');
        if (!(canvas.getContext('webgl2') || canvas.getContext('webgl'))) {
          setFallback(true);
          return;
        }
        const maplibre = await import('maplibre-gl');
        if (cancelled || !containerRef.current) return;
        maplibre.setWorkerUrl('/maplibre-gl-worker.mjs');

        map = new maplibre.Map({
          container: containerRef.current,
          style: OPENFREEMAP_STYLE,
          center: point.center,
          zoom: 17,
          attributionControl: false,
        });

        const color = BUILDING_TYPE_COLORS[point.classification] ?? '#176448';
        map.on('load', () => {
          if (!map || cancelled) return;
          if (point.geometry.type === 'Point') {
            new maplibre.Marker({ color }).setLngLat(point.center).addTo(map);
          } else {
            map.addSource('shared-point', {
              type: 'geojson',
              data: {
                type: 'Feature',
                properties: {},
                geometry: point.geometry as unknown as GeoJSON.Geometry,
              },
            });
            map.addLayer({
              id: 'shared-point-fill',
              type: 'fill',
              source: 'shared-point',
              paint: { 'fill-color': color, 'fill-opacity': 0.35 },
            });
            map.addLayer({
              id: 'shared-point-line',
              type: 'line',
              source: 'shared-point',
              paint: { 'line-color': color, 'line-width': 2.5 },
            });
          }
        });
      } catch {
        if (!cancelled) setFallback(true);
      }
    }

    void init();
    return () => {
      cancelled = true;
      map?.remove();
    };
  }, [point]);

  if (fallback) {
    return (
      <div className="flex h-[240px] flex-col items-center justify-center rounded-[12px] border border-border bg-background p-4 text-center">
        <MapPin className="h-6 w-6 text-accent" aria-hidden="true" />
        <p className="mt-2 font-mono text-[13px] text-foreground">
          {point.center[1].toFixed(6)}, {point.center[0].toFixed(6)}
        </p>
        <p className="mt-1 text-[12px] text-muted-foreground">
          {isEn
            ? 'Interactive map preview unavailable. Use the Google Maps link below.'
            : 'Pratinjau peta interaktif tidak tersedia. Gunakan tautan Google Maps di bawah.'}
        </p>
      </div>
    );
  }

  return (
    <div className="relative h-[280px] w-full overflow-hidden rounded-[12px] border border-border bg-background sm:h-[340px]">
      <div
        ref={containerRef}
        className="h-full w-full"
        aria-label={isEn ? 'Shared location map' : 'Peta lokasi yang dibagikan'}
      />
      <div className="pointer-events-none absolute right-2 bottom-2 rounded-[6px] bg-surface/90 px-2 py-0.5 text-[11px] text-muted-foreground shadow-sm">
        OpenFreeMap © OpenMapTiles · OpenStreetMap contributors
      </div>
    </div>
  );
}

function PublicPhotoGallery({
  photoUrls,
  placeTitle,
}: {
  photoUrls: string[];
  placeTitle: string;
}) {
  const { locale } = useI18n();
  const isEn = locale === 'en';
  const [activeIndex, setActiveIndex] = useState(0);
  const [lightboxOpen, setLightboxOpen] = useState(false);

  const count = photoUrls.length;
  const safeIndex = activeIndex < count ? activeIndex : 0;

  const goPrev = useCallback(() => {
    setActiveIndex((prev) => (prev - 1 + count) % count);
  }, [count]);

  const goNext = useCallback(() => {
    setActiveIndex((prev) => (prev + 1) % count);
  }, [count]);

  useEffect(() => {
    if (!lightboxOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') setLightboxOpen(false);
      else if (e.key === 'ArrowLeft' && count > 1) goPrev();
      else if (e.key === 'ArrowRight' && count > 1) goNext();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [count, goNext, goPrev, lightboxOpen]);

  if (count === 0) return null;

  const currentUrl = photoUrls[safeIndex];

  return (
    <section
      aria-label={isEn ? 'Place photo gallery' : 'Galeri foto lokasi'}
      className="space-y-2.5"
    >
      <div className="flex items-center justify-between gap-2">
        <h2 className="pw-type-section-title flex items-center gap-1.5">
          <Images className="h-4 w-4 text-accent" aria-hidden="true" />
          <span>{isEn ? 'Photos' : 'Galeri Foto'}</span>
        </h2>
        <span className="pw-type-supporting tabular-nums">
          {safeIndex + 1} / {count}
        </span>
      </div>

      {/* Main featured photo */}
      <div className="relative overflow-hidden rounded-[12px] border border-border bg-surface-muted">
        <button
          type="button"
          onClick={() => setLightboxOpen(true)}
          aria-label={isEn ? 'Open full photo view' : 'Perbesar foto'}
          className="group relative block aspect-[16/10] w-full overflow-hidden focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring"
        >
          <img
            src={currentUrl}
            alt={`${placeTitle} — ${isEn ? 'photo' : 'foto'} ${safeIndex + 1}`}
            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.01]"
          />
          <span
            aria-hidden="true"
            className="absolute right-2.5 bottom-2.5 inline-flex items-center gap-1 rounded-full bg-black/60 px-2.5 py-1 text-[11px] font-medium text-white backdrop-blur-xs"
          >
            <Maximize2 className="h-3 w-3" />
            <span>{isEn ? 'Zoom' : 'Perbesar'}</span>
          </span>
        </button>

        {count > 1 && (
          <>
            <button
              type="button"
              onClick={goPrev}
              aria-label={isEn ? 'Previous photo' : 'Foto sebelumnya'}
              className="pw-pressable absolute top-1/2 left-2.5 inline-flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full border border-border bg-surface/92 text-foreground shadow-[var(--pw-shadow-md)] backdrop-blur-xs hover:bg-surface"
            >
              <ChevronLeft className="h-5 w-5" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={goNext}
              aria-label={isEn ? 'Next photo' : 'Foto berikutnya'}
              className="pw-pressable absolute top-1/2 right-2.5 inline-flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full border border-border bg-surface/92 text-foreground shadow-[var(--pw-shadow-md)] backdrop-blur-xs hover:bg-surface"
            >
              <ChevronRight className="h-5 w-5" aria-hidden="true" />
            </button>
          </>
        )}
      </div>

      {/* Thumbnail strip */}
      {count > 1 && (
        <div
          className="flex gap-2 overflow-x-auto pb-1"
          role="tablist"
          aria-label={isEn ? 'Select gallery photo' : 'Pilih foto galeri'}
        >
          {photoUrls.map((url, idx) => {
            const active = idx === safeIndex;
            return (
              <button
                key={url}
                type="button"
                role="tab"
                aria-selected={active}
                aria-label={`${isEn ? 'Photo' : 'Foto'} ${idx + 1}`}
                onClick={() => setActiveIndex(idx)}
                className={`pw-pressable relative h-16 w-20 shrink-0 overflow-hidden rounded-[8px] border-2 transition-opacity ${
                  active
                    ? 'border-accent opacity-100 ring-2 ring-focus-ring/35'
                    : 'border-border opacity-75 hover:opacity-100'
                }`}
              >
                <img
                  src={url}
                  alt={`${placeTitle} thumbnail ${idx + 1}`}
                  className="h-full w-full object-cover"
                />
              </button>
            );
          })}
        </div>
      )}

      {/* Fullscreen Lightbox */}
      {lightboxOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={isEn ? 'Photo lightbox' : 'Pratinjau foto layar penuh'}
          className="pw-backdrop-in fixed inset-0 z-50 flex flex-col items-center justify-center bg-black/88 p-4 backdrop-blur-xs"
          onClick={() => setLightboxOpen(false)}
        >
          <div
            className="relative flex w-full max-w-4xl flex-col items-center gap-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex w-full items-center justify-between text-white">
              <span className="text-[13px] font-medium tabular-nums">
                {placeTitle} · {safeIndex + 1} / {count}
              </span>
              <button
                type="button"
                onClick={() => setLightboxOpen(false)}
                aria-label={isEn ? 'Close photo view' : 'Tutup tampilan foto'}
                className="pw-pressable inline-flex h-11 w-11 items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/25"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            <div className="relative flex w-full items-center justify-center">
              <img
                src={currentUrl}
                alt={`${placeTitle} — ${isEn ? 'photo' : 'foto'} ${safeIndex + 1}`}
                className="max-h-[75dvh] max-w-full rounded-[12px] object-contain"
              />
              {count > 1 && (
                <>
                  <button
                    type="button"
                    onClick={goPrev}
                    aria-label={isEn ? 'Previous photo' : 'Foto sebelumnya'}
                    className="pw-pressable absolute top-1/2 left-2 inline-flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full bg-black/60 text-white hover:bg-black/80"
                  >
                    <ChevronLeft className="h-6 w-6" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={goNext}
                    aria-label={isEn ? 'Next photo' : 'Foto berikutnya'}
                    className="pw-pressable absolute top-1/2 right-2 inline-flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full bg-black/60 text-white hover:bg-black/80"
                  >
                    <ChevronRight className="h-6 w-6" aria-hidden="true" />
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}

export default function PublicShareView({ token }: { token: string }) {
  const { locale, setLocale } = useI18n();
  const isEn = locale === 'en';
  const [point, setPoint] = useState<PublicSharedPointDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    void getPublicSharedPoint(token)
      .then((data) => {
        if (active) setPoint(data);
      })
      .catch((err) => {
        if (!active) return;
        setError(
          err instanceof ApiClientError && err.status === 404
            ? isEn
              ? 'This share link is invalid, revoked, or has expired.'
              : 'Tautan berbagi ini tidak valid, sudah dicabut, atau kedaluwarsa.'
            : err instanceof ApiClientError
              ? err.message
              : isEn
                ? 'Failed to load shared location.'
                : 'Gagal memuat lokasi yang dibagikan.',
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [isEn, token]);

  const placeTitle = point
    ? (point.label ?? formatClassification(point.classification, locale))
    : '';
  const hasDetails = Boolean(
    point &&
      (point.categorySubtype ||
        (point.operationalStatus && point.operationalStatus !== 'UNKNOWN') ||
        point.operatingHours ||
        point.shortDescription),
  );

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="sticky top-0 z-20 border-b border-border bg-surface/95 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-2xl items-center justify-between gap-3 px-4 sm:px-6">
          <Link href="/" className="inline-flex min-h-[44px] items-center" aria-label="PetaWarga">
            <BrandLogo size="sm" />
          </Link>
          <div
            role="group"
            aria-label="Language"
            className="inline-flex rounded-[8px] border border-border bg-surface-muted p-0.5 text-[12px] font-semibold"
          >
            <button
              type="button"
              onClick={() => setLocale('id')}
              aria-pressed={locale === 'id'}
              className={`pw-pressable min-h-[32px] rounded-[6px] px-2.5 ${
                locale === 'id'
                  ? 'bg-surface text-foreground shadow-[var(--pw-shadow-sm)]'
                  : 'text-muted-foreground'
              }`}
            >
              ID
            </button>
            <button
              type="button"
              onClick={() => setLocale('en')}
              aria-pressed={locale === 'en'}
              className={`pw-pressable min-h-[32px] rounded-[6px] px-2.5 ${
                locale === 'en'
                  ? 'bg-surface text-foreground shadow-[var(--pw-shadow-sm)]'
                  : 'text-muted-foreground'
              }`}
            >
              EN
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-2xl space-y-5 px-4 py-6 sm:px-6">
        {loading ? (
          <AsyncState
            kind="loading"
            title={isEn ? 'Loading shared location...' : 'Memuat lokasi...'}
          />
        ) : error || !point ? (
          <AsyncState
            kind="error"
            title={isEn ? 'Location unavailable' : 'Lokasi tidak tersedia'}
            description={error ?? undefined}
            action={
              <Link
                href="/"
                className="pw-pressable inline-flex min-h-[44px] items-center rounded-[8px] bg-primary px-4 text-[13px] font-semibold text-primary-foreground"
              >
                {isEn ? 'Back to home' : 'Kembali ke beranda'}
              </Link>
            }
          />
        ) : (
          <article className="space-y-5 rounded-[14px] border border-border bg-surface p-4 shadow-[var(--pw-shadow-sm)] sm:p-6">
            {/* Header & Badges */}
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <StatusBadge tone="accent">
                  {formatClassification(point.classification, locale)}
                </StatusBadge>
                {point.categorySubtype && (
                  <StatusBadge tone="unknown">
                    <Store className="h-3 w-3" aria-hidden="true" />
                    {point.categorySubtype}
                  </StatusBadge>
                )}
                {point.operationalStatus && point.operationalStatus !== 'UNKNOWN' && (
                  <StatusBadge tone={operationalStatusTone(point.operationalStatus)}>
                    {formatOperationalStatus(point.operationalStatus, locale)}
                  </StatusBadge>
                )}
              </div>
              <h1 className="pw-type-page-title">{placeTitle}</h1>
            </div>

            {/* Interactive Multi-Image Photo Gallery (only OWNER-opted-in photos) */}
            {point.photoUrls && point.photoUrls.length > 0 && (
              <PublicPhotoGallery photoUrls={point.photoUrls} placeTitle={placeTitle} />
            )}

            {/* Interactive Map */}
            <MiniPublicMap point={point} />

            {/* Shop / Facility Details & Description */}
            {hasDetails && (
              <section
                aria-label={isEn ? 'Place details and description' : 'Detail dan deskripsi lokasi'}
                className="space-y-3 rounded-[12px] border border-border bg-background p-4"
              >
                <h2 className="pw-type-section-title flex items-center gap-1.5">
                  <FileText className="h-4 w-4 text-accent" aria-hidden="true" />
                  <span>
                    {point.classification === 'COMMERCIAL'
                      ? isEn
                        ? 'Shop Details'
                        : 'Detail Toko / Usaha'
                      : isEn
                        ? 'Location Details'
                        : 'Detail Lokasi'}
                  </span>
                </h2>

                {point.operatingHours && (
                  <div className="flex items-start gap-2.5 text-[13.5px]">
                    <Clock className="mt-0.5 h-4 w-4 shrink-0 text-accent" aria-hidden="true" />
                    <div>
                      <p className="pw-type-supporting font-medium">
                        {isEn ? 'Operating hours' : 'Jam operasional'}
                      </p>
                      <p className="font-medium text-foreground">{point.operatingHours}</p>
                    </div>
                  </div>
                )}

                {point.shortDescription && (
                  <div className="border-t border-border/70 pt-3">
                    <p className="pw-type-supporting mb-1 font-medium">
                      {isEn ? 'Description' : 'Deskripsi'}
                    </p>
                    <p className="pw-type-body whitespace-pre-line text-foreground/90">
                      {point.shortDescription}
                    </p>
                  </div>
                )}
              </section>
            )}

            {/* Coordinates & Google Maps Navigation CTA */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
              <p className="font-mono text-[12px] text-muted-foreground tabular-nums">
                {point.center[1].toFixed(6)}, {point.center[0].toFixed(6)}
              </p>
              <a
                href={buildGoogleMapsUrl(point.center)}
                target="_blank"
                rel="noopener noreferrer"
                className="pw-pressable inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-[10px] bg-primary px-4 text-[13px] font-semibold text-primary-foreground shadow-[var(--pw-shadow-sm)] hover:opacity-92 sm:w-auto"
              >
                <ExternalLink className="h-4 w-4" aria-hidden="true" />
                <span>{isEn ? 'Open in Google Maps' : 'Buka di Google Maps'}</span>
              </a>
            </div>

            <p className="flex items-center gap-1.5 text-[12px] text-muted-foreground">
              <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-accent" aria-hidden="true" />
              <span>
                {isEn
                  ? `Shared public non-residential link · expires ${new Date(point.expiresAt).toLocaleDateString('en-US')}.`
                  : `Tautan publik non-hunian · kedaluwarsa ${new Date(point.expiresAt).toLocaleDateString('id-ID')}.`}
              </span>
            </p>
          </article>
        )}
      </main>
    </div>
  );
}
