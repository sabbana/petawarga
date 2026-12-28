'use client';

import type { PublicSharedPointDto } from '@petawarga/contracts';
import type { Map as MapLibreMap } from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { Clock, ExternalLink, MapPin, ShieldCheck } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { AsyncState } from '@/components/ui/async-state';
import { BrandLogo } from '@/components/ui/brand-logo';
import { ApiClientError, getPublicSharedPoint } from '@/lib/api-client';
import { useI18n } from '@/lib/i18n';
import { formatClassification, formatOperationalStatus } from '@/lib/labels';
import { BUILDING_TYPE_COLORS } from '@/lib/map-markers';
import { buildGoogleMapsUrl } from '@/lib/public-share';

const OPENFREEMAP_STYLE = 'https://tiles.openfreemap.org/styles/liberty';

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
      <div className="flex h-[240px] flex-col items-center justify-center rounded-[10px] border border-border bg-background p-4 text-center">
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
    <div className="relative h-[280px] w-full overflow-hidden rounded-[10px] border border-border bg-background sm:h-[340px]">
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

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="border-b border-border bg-surface">
        <div className="mx-auto flex h-14 max-w-2xl items-center justify-between gap-3 px-4 sm:px-6">
          <Link href="/" className="inline-flex min-h-[44px] items-center" aria-label="PetaWarga">
            <BrandLogo size="sm" />
          </Link>
          <div
            role="group"
            aria-label="Language"
            className="inline-flex rounded-[8px] border border-border bg-background p-0.5 text-[11px] font-semibold"
          >
            <button
              type="button"
              onClick={() => setLocale('id')}
              aria-pressed={locale === 'id'}
              className={`min-h-[30px] rounded-[6px] px-2 ${
                locale === 'id' ? 'bg-surface text-foreground shadow-sm' : 'text-muted-foreground'
              }`}
            >
              ID
            </button>
            <button
              type="button"
              onClick={() => setLocale('en')}
              aria-pressed={locale === 'en'}
              className={`min-h-[30px] rounded-[6px] px-2 ${
                locale === 'en' ? 'bg-surface text-foreground shadow-sm' : 'text-muted-foreground'
              }`}
            >
              EN
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-2xl space-y-4 px-4 py-6 sm:px-6">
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
                className="inline-flex min-h-[44px] items-center rounded-[8px] bg-primary px-4 text-[13px] font-semibold text-primary-foreground"
              >
                {isEn ? 'Back to home' : 'Kembali ke beranda'}
              </Link>
            }
          />
        ) : (
          <article className="space-y-4 rounded-[12px] border border-border bg-surface p-4 sm:p-5">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center rounded-full border border-accent/30 bg-accent-surface px-2.5 py-0.5 text-[11px] font-semibold text-accent">
                  {formatClassification(point.classification, locale)}
                </span>
                {point.operationalStatus && point.operationalStatus !== 'UNKNOWN' && (
                  <span className="inline-flex items-center rounded-full border border-border bg-background px-2.5 py-0.5 text-[11px] font-medium text-foreground">
                    {formatOperationalStatus(point.operationalStatus, locale)}
                  </span>
                )}
              </div>
              <h1 className="text-[22px] leading-tight font-semibold tracking-tight text-foreground">
                {point.label ?? formatClassification(point.classification, locale)}
              </h1>
              {point.categorySubtype && (
                <p className="text-[13px] text-muted-foreground">{point.categorySubtype}</p>
              )}
            </div>

            <MiniPublicMap point={point} />

            {(point.operatingHours || point.shortDescription) && (
              <div className="space-y-2 rounded-[8px] border border-border bg-background p-3.5 text-[13px]">
                {point.operatingHours && (
                  <p className="flex items-center gap-2 text-foreground">
                    <Clock className="h-4 w-4 shrink-0 text-accent" aria-hidden="true" />
                    <span>{point.operatingHours}</span>
                  </p>
                )}
                {point.shortDescription && (
                  <p className="leading-relaxed text-muted-foreground">{point.shortDescription}</p>
                )}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-3">
              <p className="font-mono text-[12px] text-muted-foreground">
                {point.center[1].toFixed(6)}, {point.center[0].toFixed(6)}
              </p>
              <a
                href={buildGoogleMapsUrl(point.center)}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[8px] bg-primary px-4 text-[13px] font-semibold text-primary-foreground hover:opacity-90"
              >
                <ExternalLink className="h-4 w-4" aria-hidden="true" />
                <span>{isEn ? 'Open in Google Maps' : 'Buka di Google Maps'}</span>
              </a>
            </div>

            <p className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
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
