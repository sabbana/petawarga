'use client';

import { Check, Copy, ExternalLink, ShieldCheck } from 'lucide-react';
import { useState } from 'react';
import { useToast } from '@/components/ui/toast';
import { useI18n } from '@/lib/i18n';
import {
  BrokenBridgeIcon,
  FlameHotspotIcon,
  FloodWavePinIcon,
  LandslideSlopeIcon,
  ShareCardRadarIcon,
} from './landing-icons';

type DemoCategoryId = 'flood' | 'bridge' | 'landslide' | 'fire';

interface DemoIncidentCard {
  id: DemoCategoryId;
  color: string;
  softBg: string;
  labelId: string;
  labelEn: string;
  titleId: string;
  titleEn: string;
  areaId: string;
  areaEn: string;
  statusId: string;
  statusEn: string;
  ttlId: string;
  ttlEn: string;
  updatedId: string;
  updatedEn: string;
  metricId: string;
  metricEn: string;
  summaryId: string;
  summaryEn: string;
  geometryTypeId: string;
  geometryTypeEn: string;
  shareUrlSample: string;
  Icon: typeof FloodWavePinIcon;
}

const DEMO_CARDS: DemoIncidentCard[] = [
  {
    id: 'flood',
    color: '#B45333',
    softBg: '#FBF0EC',
    labelId: 'Banjir',
    labelEn: 'Flood',
    titleId: 'Genangan Gang Selatan (±45 cm)',
    titleEn: 'South Alley Flood (±45 cm)',
    areaId: 'Contoh Area · Dusun Kerto',
    areaEn: 'Sample Area · Kerto Hamlet',
    statusId: 'Terverifikasi',
    statusEn: 'Verified',
    ttlId: 'Hilang otomatis 48 jam',
    ttlEn: 'Auto-clears in 48h',
    updatedId: '12 menit lalu',
    updatedEn: '12 mins ago',
    metricId: 'Tinggi air ±45 cm',
    metricEn: 'Water depth ±45 cm',
    summaryId: 'Air naik di jalur bawah dekat jembatan kecil. Motor disarankan lewat jalan timur.',
    summaryEn: 'Water rising along the lower lane. Motorbikes advised to detour via east road.',
    geometryTypeId: 'Area genangan',
    geometryTypeEn: 'Flood zone',
    shareUrlSample: 'https://petawarga-web.vercel.app/incidents/contoh-banjir-48j',
    Icon: FloodWavePinIcon,
  },
  {
    id: 'bridge',
    color: '#B42318',
    softBg: '#FEF2F2',
    labelId: 'Jembatan Roboh',
    labelEn: 'Broken Bridge',
    titleId: 'Jembatan Kali Barat Terputus',
    titleEn: 'West Creek Bridge Collapsed',
    areaId: 'Contoh Area · Perbatasan RT',
    areaEn: 'Sample Area · Hamlet Border',
    statusId: 'Terverifikasi',
    statusEn: 'Verified',
    ttlId: 'Hilang otomatis 30 hari',
    ttlEn: 'Auto-clears in 30d',
    updatedId: '38 menit lalu',
    updatedEn: '38 mins ago',
    metricId: 'Akses roda 2 & 4 ditutup',
    metricEn: 'All vehicle access closed',
    summaryId: 'Fondasi jembatan tergerus arus. Warga sementara memutar lewat jalan utama selatan.',
    summaryEn: 'Bridge footing washed out. Please detour via the south main road until repaired.',
    geometryTypeId: 'Jalan terputus',
    geometryTypeEn: 'Road closed',
    shareUrlSample: 'https://petawarga-web.vercel.app/incidents/contoh-jembatan-30h',
    Icon: BrokenBridgeIcon,
  },
  {
    id: 'landslide',
    color: '#965B17',
    softBg: '#FEF4DF',
    labelId: 'Longsor',
    labelEn: 'Landslide',
    titleId: 'Tebing Jalan Bukit Menutup Separuh Jalur',
    titleEn: 'Hillside Slide Blocking Half Lane',
    areaId: 'Contoh Area · Jalur Perbukitan',
    areaEn: 'Sample Area · Hill Road',
    statusId: 'Sedang ditangani',
    statusEn: 'In progress',
    ttlId: 'Hilang otomatis 7 hari',
    ttlEn: 'Auto-clears in 7d',
    updatedId: '1 jam lalu',
    updatedEn: '1 hr ago',
    metricId: 'Warga sedang kerja bakti',
    metricEn: 'Local cleanup underway',
    summaryId: 'Material tanah menutup separuh badan jalan. Hati-hati melintas saat malam/hujan.',
    summaryEn: 'Debris covers half the road. Drive cautiously at night or during heavy rain.',
    geometryTypeId: 'Area rawan longsor',
    geometryTypeEn: 'Affected slope',
    shareUrlSample: 'https://petawarga-web.vercel.app/incidents/contoh-longsor-7h',
    Icon: LandslideSlopeIcon,
  },
  {
    id: 'fire',
    color: '#C2410C',
    softBg: '#FFF3EC',
    labelId: 'Kebakaran',
    labelEn: 'Fire',
    titleId: 'Kebakaran Lahan Kosong Dekat Gudang',
    titleEn: 'Empty Lot Fire Near Storage Shed',
    areaId: 'Contoh Area · Blok Timur',
    areaEn: 'Sample Area · East Block',
    statusId: 'Terverifikasi',
    statusEn: 'Verified',
    ttlId: 'Hilang otomatis 24 jam',
    ttlEn: 'Auto-clears in 24h',
    updatedId: '6 menit lalu',
    updatedEn: '6 mins ago',
    metricId: 'Prioritas akses pemadam',
    metricEn: 'Keep fire access clear',
    summaryId: 'Mohon kosongkan akses masuk gang timur untuk mobil damkar dan relawan.',
    summaryEn: 'Please keep the east lane clear for fire trucks and local volunteers.',
    geometryTypeId: 'Titik lokasi',
    geometryTypeEn: 'Location pin',
    shareUrlSample: 'https://petawarga-web.vercel.app/incidents/contoh-kebakaran-24j',
    Icon: FlameHotspotIcon,
  },
];

export default function IncidentShareSimulator() {
  const { locale } = useI18n();
  const toast = useToast();
  const isEn = locale === 'en';
  const [activeId, setActiveId] = useState<DemoCategoryId>('flood');
  const [copied, setCopied] = useState(false);

  const card = DEMO_CARDS.find((c) => c.id === activeId) ?? DEMO_CARDS[0]!;
  const ActiveIcon = card.Icon;
  const title = isEn ? card.titleEn : card.titleId;
  const area = isEn ? card.areaEn : card.areaId;
  const status = isEn ? card.statusEn : card.statusId;
  const ttl = isEn ? card.ttlEn : card.ttlId;
  const updated = isEn ? card.updatedEn : card.updatedId;
  const metric = isEn ? card.metricEn : card.metricId;
  const summary = isEn ? card.summaryEn : card.summaryId;
  const geomType = isEn ? card.geometryTypeEn : card.geometryTypeId;
  const label = isEn ? card.labelEn : card.labelId;

  const redactedShareText = isEn
    ? `⚠️ [${label.toUpperCase()} · ${status}] ${title}\n📍 ${area} (${metric})\nℹ️ ${summary}\n🗺️ Live map (no home addresses included): ${card.shareUrlSample}`
    : `⚠️ [${label.toUpperCase()} · ${status}] ${title}\n📍 ${area} (${metric})\nℹ️ ${summary}\n🗺️ Cek peta lokasi (tanpa data rumah warga): ${card.shareUrlSample}`;

  async function handleCopyPreview(): Promise<void> {
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard) {
        await navigator.clipboard.writeText(redactedShareText);
      }
      setCopied(true);
      toast.success(
        isEn
          ? 'Sample message copied. Zero home addresses or reporter names included.'
          : 'Contoh pesan WA disalin! Tanpa alamat rumah atau nama pelapor.',
      );
      window.setTimeout(() => setCopied(false), 2400);
    } catch {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2400);
    }
  }

  return (
    <div className="space-y-5">
      {/* Category Toggle Pills */}
      <div
        role="tablist"
        aria-label={isEn ? 'Choose sample incident category' : 'Pilih contoh kategori insiden'}
        className="flex flex-wrap gap-2"
      >
        {DEMO_CARDS.map((item) => {
          const Icon = item.Icon;
          const active = item.id === card.id;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => {
                setActiveId(item.id);
                setCopied(false);
              }}
              className={`inline-flex min-h-[44px] items-center gap-2 rounded-[12px] border px-4 text-[14px] font-semibold transition-all ${
                active
                  ? 'border-primary bg-primary text-primary-foreground shadow-sm'
                  : 'border-border bg-surface text-foreground hover:border-accent/40 hover:bg-accent-surface/60'
              }`}
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span>{isEn ? item.labelEn : item.labelId}</span>
            </button>
          );
        })}
      </div>

      {/* 2-column Interactive Preview: Left = Incident Detail Card, Right = Safe WhatsApp/Social Snapshot */}
      <div className="grid gap-5 lg:grid-cols-2">
        {/* Left: Incident Report Card */}
        <article className="flex flex-col justify-between gap-4 rounded-[18px] border border-border bg-surface p-5 shadow-xs">
          <div className="space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[12px] font-semibold text-white"
                  style={{ backgroundColor: card.color }}
                >
                  <ActiveIcon className="h-3.5 w-3.5" />
                  {label}
                </span>
                <span className="inline-flex items-center rounded-full bg-accent-surface px-3 py-1 text-[12px] font-semibold text-accent">
                  {status}
                </span>
              </div>
              <span className="text-[12px] font-medium text-muted-foreground">
                {updated} · {ttl}
              </span>
            </div>

            <div>
              <h3 className="text-[19px] leading-snug font-bold tracking-tight text-foreground sm:text-[20px]">
                {title}
              </h3>
              <p className="mt-1 text-[13px] font-medium text-muted-foreground">
                {area} · {geomType}
              </p>
            </div>

            <p className="text-[14.5px] leading-[1.6] text-foreground/85 sm:text-[15px]">{summary}</p>

            {/* Mini schematic visual of the selected geometry */}
            <div className="relative h-[126px] w-full overflow-hidden rounded-[12px] border border-border bg-[#EDF2EC] dark:bg-[#19231E]">
              <svg
                viewBox="0 0 400 126"
                role="img"
                aria-label={isEn ? `Map snapshot for ${title}` : `Cuplikan peta untuk ${title}`}
                className="h-full w-full"
              >
                <rect width="400" height="126" fill="#EEF3EE" />
                <path d="M0 38 Q130 28 240 44 T400 32" fill="none" stroke="#BBDDF3" strokeWidth="14" />
                <rect x="0" y="76" width="400" height="14" fill="#FFFFFF" />
                <rect x="188" y="0" width="14" height="126" fill="#FFFFFF" />
                {card.id === 'flood' && (
                  <g>
                    <polygon
                      points="116,58 248,54 256,108 122,110"
                      fill="#B45333"
                      fillOpacity="0.32"
                      stroke="#B45333"
                      strokeWidth="2.5"
                    />
                    <circle cx="186" cy="83" r="8" fill="#B45333" stroke="#FFFFFF" strokeWidth="2.5" />
                  </g>
                )}
                {card.id === 'bridge' && (
                  <g>
                    <line x1="195" y1="18" x2="195" y2="68" stroke="#FFFFFF" strokeWidth="10" strokeLinecap="round" />
                    <line
                      x1="195"
                      y1="18"
                      x2="195"
                      y2="68"
                      stroke="#B42318"
                      strokeWidth="5"
                      strokeDasharray="8 5"
                      strokeLinecap="round"
                    />
                    <circle cx="195" cy="43" r="8" fill="#B42318" stroke="#FFFFFF" strokeWidth="2.5" />
                  </g>
                )}
                {card.id === 'landslide' && (
                  <g>
                    <polygon
                      points="214,48 286,56 276,102 204,96"
                      fill="#965B17"
                      fillOpacity="0.35"
                      stroke="#965B17"
                      strokeWidth="2.5"
                    />
                    <circle cx="246" cy="76" r="8" fill="#965B17" stroke="#FFFFFF" strokeWidth="2.5" />
                  </g>
                )}
                {card.id === 'fire' && (
                  <g>
                    <circle cx="246" cy="68" r="24" fill="#C2410C" fillOpacity="0.2" />
                    <circle cx="246" cy="68" r="10" fill="#C2410C" stroke="#FFFFFF" strokeWidth="2.5" />
                  </g>
                )}
              </svg>
              <span className="absolute right-2 bottom-2 rounded-full bg-surface/95 px-3 py-1 text-[12px] font-semibold text-foreground shadow-xs">
                {metric}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3 text-[13px] text-muted-foreground">
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck className="h-4 w-4 text-accent" aria-hidden="true" />
              {isEn ? 'Sample data · Auto-clears on schedule' : 'Data contoh · Hilang otomatis sesuai jadwal'}
            </span>
          </div>
        </article>

        {/* Right: Redacted / Safe WhatsApp & Social Share Card Preview */}
        <div className="flex flex-col justify-between gap-4 rounded-[18px] border border-border bg-background p-5">
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-[13.5px] font-semibold text-foreground">
                <ShareCardRadarIcon className="h-4 w-4 text-accent" />
                {isEn ? 'WhatsApp / Social Share Preview' : 'Tampilan saat di-share ke WA'}
              </span>
              <span className="rounded-full bg-accent-surface px-2.5 py-0.5 text-[12px] font-semibold text-accent">
                {isEn ? 'No home data' : 'Tanpa data rumah'}
              </span>
            </div>

            {/* Simulated WhatsApp bubble */}
            <div className="rounded-[14px] border border-accent/25 bg-accent-surface/75 p-4 text-foreground shadow-xs">
              <div className="rounded-[10px] border border-border bg-surface/92 p-3">
                <p className="text-[12px] font-bold tracking-wide uppercase" style={{ color: card.color }}>
                  {label} · {status}
                </p>
                <p className="mt-0.5 text-[14.5px] font-bold leading-snug">{title}</p>
                <p className="mt-1 text-[13px] leading-relaxed text-muted-foreground">{summary}</p>
                <p className="mt-1.5 inline-flex items-center gap-1 font-mono text-[12px] text-muted-foreground">
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                  petawarga-web.vercel.app
                </p>
              </div>
              <pre className="mt-3 whitespace-pre-wrap font-sans text-[13px] leading-relaxed text-foreground/90">
                {redactedShareText}
              </pre>
            </div>

            {/* Explicit Redaction Checklist */}
            <div className="grid grid-cols-1 gap-2.5 text-[13px] sm:grid-cols-2">
              <div className="rounded-[10px] border border-border bg-surface/90 px-3.5 py-2.5">
                <p className="font-semibold text-accent">
                  {isEn ? 'Shown publicly' : 'Ikut tampil di link'}
                </p>
                <p className="mt-1 leading-relaxed text-muted-foreground">
                  {isEn
                    ? 'Location, category, status, active duration & approved photos.'
                    : 'Lokasi kejadian, kategori, status, masa aktif & foto yang diizinkan.'}
                </p>
              </div>
              <div className="rounded-[10px] border border-border bg-surface/90 px-3.5 py-2.5">
                <p className="font-semibold text-destructive">
                  {isEn ? 'Always hidden' : 'Tetap dirahasiakan'}
                </p>
                <p className="mt-1 leading-relaxed text-muted-foreground">
                  {isEn
                    ? 'Home addresses, neighbor names, personal notes & reporter name.'
                    : 'Alamat rumah, nama tetangga, catatan pribadi & nama pelapor.'}
                </p>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              void handleCopyPreview();
            }}
            className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-[12px] bg-primary px-4 text-[14px] font-semibold text-primary-foreground transition-opacity hover:opacity-92"
          >
            {copied ? (
              <>
                <Check className="h-4 w-4" aria-hidden="true" />
                <span>{isEn ? 'Sample message copied!' : 'Contoh pesan tersalin!'}</span>
              </>
            ) : (
              <>
                <Copy className="h-4 w-4" aria-hidden="true" />
                <span>{isEn ? 'Copy sample message' : 'Salin contoh pesan WA'}</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
