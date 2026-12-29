import { ImageResponse } from 'next/og';
import {
  buildIncidentOgCopy,
  computeIncidentOgMapLayout,
  fetchPublicIncidentMapServer,
  fetchTileImages,
  OG_IMAGE_HEIGHT,
  OG_IMAGE_WIDTH,
} from '@/lib/public-incident-og';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const alt = 'PetaWarga — Peta Kejadian & Kondisi Lingkungan';
export const size = { width: OG_IMAGE_WIDTH, height: OG_IMAGE_HEIGHT };
export const contentType = 'image/png';

export default async function IncidentOpenGraphImage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const data = await fetchPublicIncidentMapServer(token);
  const copy = buildIncidentOgCopy(data);
  const items = data?.items ?? [];
  const layout = computeIncidentOgMapLayout(items);
  const tileImages = items.length > 0 ? await fetchTileImages(layout.tiles) : [];
  const hasRealMap = tileImages.length > 0;

  return new ImageResponse(
    (
      <div
        style={{
          position: 'relative',
          width: OG_IMAGE_WIDTH,
          height: OG_IMAGE_HEIGHT,
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          backgroundColor: '#E8EFEA',
          overflow: 'hidden',
          fontFamily: 'sans-serif',
        }}
      >
        {/* Background Layer: Real Esri World Street Map Tiles (Option 1) or Clean Vector Fallback */}
        {hasRealMap ? (
          <div
            style={{
              position: 'absolute',
              inset: 0,
              display: 'flex',
            }}
          >
            {tileImages.map((tile, idx) => (
              <img
                key={idx}
                src={tile.dataUri}
                width={256}
                height={256}
                alt=""
                style={{
                  position: 'absolute',
                  left: tile.left,
                  top: tile.top,
                  width: 256,
                  height: 256,
                }}
              />
            ))}
          </div>
        ) : (
          <svg
            width={OG_IMAGE_WIDTH}
            height={OG_IMAGE_HEIGHT}
            viewBox={`0 0 ${OG_IMAGE_WIDTH} ${OG_IMAGE_HEIGHT}`}
            style={{ position: 'absolute', top: 0, left: 0 }}
          >
            <rect width={OG_IMAGE_WIDTH} height={OG_IMAGE_HEIGHT} fill="#EBF2ED" />
            <path
              d="M0 70 H600 M0 140 H600 M0 210 H600 M100 0 V315 M230 0 V315 M370 0 V315 M500 0 V315"
              stroke="#D2E0D7"
              strokeWidth="1.5"
            />
            <path
              d="M-10 170 Q 160 110 310 135 T 610 95"
              fill="none"
              stroke="#FFFFFF"
              strokeWidth="10"
            />
            <path
              d="M180 -10 Q 215 110 255 320"
              fill="none"
              stroke="#FFFFFF"
              strokeWidth="8"
            />
          </svg>
        )}

        {/* Incident Geometry Overlays (Polygons, Dashed Road Lines, Point Markers) */}
        {layout.overlays.length > 0 && (
          <svg
            width={OG_IMAGE_WIDTH}
            height={OG_IMAGE_HEIGHT}
            viewBox={`0 0 ${OG_IMAGE_WIDTH} ${OG_IMAGE_HEIGHT}`}
            style={{ position: 'absolute', top: 0, left: 0 }}
          >
            {layout.overlays.map((ov, idx) => {
              if (ov.kind === 'Polygon' && ov.points.length >= 3) {
                const pts = ov.points.map((p) => `${p.x},${p.y}`).join(' ');
                return (
                  <g key={idx}>
                    <polygon
                      points={pts}
                      fill={ov.color}
                      fillOpacity="0.34"
                      stroke={ov.color}
                      strokeWidth="3"
                    />
                    <circle
                      cx={ov.center.x}
                      cy={ov.center.y}
                      r="6.5"
                      fill={ov.color}
                      stroke="#FFFFFF"
                      strokeWidth="2.2"
                    />
                  </g>
                );
              }
              if (ov.kind === 'LineString' && ov.points.length >= 2) {
                const pts = ov.points.map((p) => `${p.x},${p.y}`).join(' ');
                return (
                  <g key={idx}>
                    <polyline
                      points={pts}
                      fill="none"
                      stroke="#FFFFFF"
                      strokeWidth="8"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                    <polyline
                      points={pts}
                      fill="none"
                      stroke={ov.color}
                      strokeWidth="4.5"
                      strokeDasharray="9 6"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                    <circle
                      cx={ov.center.x}
                      cy={ov.center.y}
                      r="6.5"
                      fill={ov.color}
                      stroke="#FFFFFF"
                      strokeWidth="2.2"
                    />
                  </g>
                );
              }
              return (
                <g key={idx}>
                  <circle cx={ov.center.x} cy={ov.center.y} r="18" fill={ov.color} fillOpacity="0.22" />
                  <circle cx={ov.center.x} cy={ov.center.y} r="9.5" fill={ov.color} stroke="#FFFFFF" strokeWidth="2.8" />
                </g>
              );
            })}
          </svg>
        )}

        {/* Top Bar: PetaWarga brand pill + Active count pill */}
        <div
          style={{
            position: 'relative',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '14px 18px 0 18px',
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 6,
              backgroundColor: 'rgba(15, 31, 24, 0.90)',
              color: '#FFFFFF',
              padding: '5px 11px',
              borderRadius: 999,
              fontSize: 12,
              fontWeight: 700,
              letterSpacing: '-0.02em',
            }}
          >
            <div
              style={{
                width: 8,
                height: 8,
                borderRadius: 999,
                backgroundColor: '#34D399',
                display: 'flex',
              }}
            />
            <span>PetaWarga</span>
          </div>

          {copy.countLabel ? (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                backgroundColor: 'rgba(255, 255, 255, 0.95)',
                color: '#0F1F18',
                padding: '5px 10px',
                borderRadius: 999,
                fontSize: 11,
                fontWeight: 700,
                border: '1px solid rgba(15, 31, 24, 0.14)',
              }}
            >
              {copy.countLabel}
            </div>
          ) : (
            <div style={{ display: 'flex' }} />
          )}
        </div>

        {/* Bottom Floating Incident Card */}
        <div
          style={{
            position: 'relative',
            display: 'flex',
            flexDirection: 'column',
            margin: '0 18px 16px 18px',
            padding: '12px 15px',
            borderRadius: 12,
            backgroundColor: 'rgba(15, 28, 22, 0.93)',
            border: '1px solid rgba(255, 255, 255, 0.14)',
            color: '#FFFFFF',
            gap: 5,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                backgroundColor: copy.badgeColor,
                color: '#FFFFFF',
                padding: '3px 8px',
                borderRadius: 999,
                fontSize: 9.5,
                fontWeight: 700,
                letterSpacing: '0.04em',
              }}
            >
              {copy.badgeText}
            </div>
            <div
              style={{
                display: 'flex',
                color: '#B8CEC2',
                fontSize: 10.5,
                fontWeight: 600,
              }}
            >
              {copy.locationLabel}
            </div>
          </div>

          <div
            style={{
              display: 'flex',
              fontSize: 20,
              fontWeight: 800,
              lineHeight: 1.18,
              letterSpacing: '-0.02em',
              color: '#FFFFFF',
            }}
          >
            {copy.headline.length > 68 ? `${copy.headline.slice(0, 65)}...` : copy.headline}
          </div>

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 10,
              fontSize: 10.5,
              color: '#D2E2D9',
            }}
          >
            <span>
              {copy.subline.length > 74 ? `${copy.subline.slice(0, 71)}...` : copy.subline}
            </span>
            <span style={{ fontSize: 9, color: '#8FA89B', flexShrink: 0 }}>
              {hasRealMap ? '© Esri · OpenStreetMap' : 'PetaWarga · Terverifikasi'}
            </span>
          </div>
        </div>
      </div>
    ),
    {
      width: OG_IMAGE_WIDTH,
      height: OG_IMAGE_HEIGHT,
      headers: {
        'Cache-Control': 'public, max-age=60, s-maxage=60',
        'X-Robots-Tag': 'noindex, nofollow',
      },
    },
  );
}
