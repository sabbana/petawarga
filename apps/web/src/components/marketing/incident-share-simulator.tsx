'use client';

import { ArrowRight, Check, CheckCheck, Copy, ShieldCheck } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { useToast } from '@/components/ui/toast';
import { useI18n } from '@/lib/i18n';
import {
  BrokenBridgeIcon,
  FlameHotspotIcon,
  FloodWavePinIcon,
  LandslideSlopeIcon,
} from './landing-icons';

type DemoCategoryId = 'flood' | 'bridge' | 'landslide' | 'fire';

interface DemoIncidentCard {
  id: DemoCategoryId;
  color: string;
  labelId: string;
  labelEn: string;
  titleId: string;
  titleEn: string;
  ogMetaId: string;
  ogMetaEn: string;
  statusId: string;
  statusEn: string;
  ttlId: string;
  ttlEn: string;
  metricId: string;
  metricEn: string;
  chatTextId: string;
  chatTextEn: string;
  sentTime: string;
  shareUrlSample: string;
  Icon: typeof FloodWavePinIcon;
}

const DEMO_CARDS: DemoIncidentCard[] = [
  {
    id: 'flood',
    color: '#B45333',
    labelId: 'Banjir',
    labelEn: 'Flood',
    titleId: 'Genangan Gang Selatan (±45 cm)',
    titleEn: 'South Alley Flood (±45 cm)',
    ogMetaId: 'Dusun Kerto · Terverifikasi · Hilang otomatis 48 jam',
    ogMetaEn: 'Kerto Hamlet · Verified · Auto-clears in 48h',
    statusId: 'Terverifikasi',
    statusEn: 'Verified',
    ttlId: 'Hilang otomatis 48 jam',
    ttlEn: 'Auto-clears in 48h',
    metricId: 'Tinggi air ±45 cm',
    metricEn: 'Water depth ±45 cm',
    chatTextId:
      'Hati-hati ya, Gang Selatan mulai tergenang ±45 cm dekat jembatan kecil. Motor lewat jalan timur dulu. Titiknya bisa dicek di sini:',
    chatTextEn:
      'Heads up everyone, South Alley is flooded (~45 cm) near the footbridge. Motorbikes please detour via east road. Check the spot here:',
    sentTime: '21.51',
    shareUrlSample: 'https://petawarga-web.vercel.app/incidents/contoh-banjir',
    Icon: FloodWavePinIcon,
  },
  {
    id: 'bridge',
    color: '#B42318',
    labelId: 'Jembatan Roboh',
    labelEn: 'Broken Bridge',
    titleId: 'Jembatan Kali Barat Terputus',
    titleEn: 'West Creek Bridge Collapsed',
    ogMetaId: 'Perbatasan RT · Terverifikasi · Hilang otomatis 30 hari',
    ogMetaEn: 'Hamlet Border · Verified · Auto-clears in 30d',
    statusId: 'Terverifikasi',
    statusEn: 'Verified',
    ttlId: 'Hilang otomatis 30 hari',
    ttlEn: 'Auto-clears in 30d',
    metricId: 'Akses ditutup total',
    metricEn: 'All access closed',
    chatTextId:
      'Info warga, fondasi Jembatan Kali Barat ambles dan sementara ditutup total. Yang mau melintas bisa putar lewat jalan selatan:',
    chatTextEn:
      'Quick alert: West Creek Bridge footing washed out and the crossing is closed. Please detour via the south main road:',
    sentTime: '07.14',
    shareUrlSample: 'https://petawarga-web.vercel.app/incidents/contoh-jembatan',
    Icon: BrokenBridgeIcon,
  },
  {
    id: 'landslide',
    color: '#965B17',
    labelId: 'Longsor',
    labelEn: 'Landslide',
    titleId: 'Tebing Jalan Bukit Menutup Separuh Jalur',
    titleEn: 'Hillside Slide Blocking Half Lane',
    ogMetaId: 'Jalur Perbukitan · Sedang ditangani · Hilang otomatis 7 hari',
    ogMetaEn: 'Hill Road · In progress · Auto-clears in 7d',
    statusId: 'Sedang ditangani',
    statusEn: 'In progress',
    ttlId: 'Hilang otomatis 7 hari',
    ttlEn: 'Auto-clears in 7d',
    metricId: 'Separuh jalur tertutup',
    metricEn: 'Half lane blocked',
    chatTextId:
      'Tebing jalan bukit longsor menutup separuh jalur. Warga lagi kerja bakti, pelan-pelan kalau lewat malam atau hujan. Lokasinya di sini:',
    chatTextEn:
      'Hillside slide is blocking half the lane. Cleanup is underway—drive slowly at night or in rain. Exact spot:',
    sentTime: '18.25',
    shareUrlSample: 'https://petawarga-web.vercel.app/incidents/contoh-longsor',
    Icon: LandslideSlopeIcon,
  },
  {
    id: 'fire',
    color: '#C2410C',
    labelId: 'Kebakaran',
    labelEn: 'Fire',
    titleId: 'Kebakaran Lahan Kosong Dekat Gudang',
    titleEn: 'Empty Lot Fire Near Storage Shed',
    ogMetaId: 'Blok Timur · Terverifikasi · Hilang otomatis 24 jam',
    ogMetaEn: 'East Block · Verified · Auto-clears in 24h',
    statusId: 'Terverifikasi',
    statusEn: 'Verified',
    ttlId: 'Hilang otomatis 24 jam',
    ttlEn: 'Auto-clears in 24h',
    metricId: 'Buka akses damkar',
    metricEn: 'Keep fire access clear',
    chatTextId:
      'Mohon bantu kosongkan akses masuk gang timur, ada kebakaran lahan kosong dekat gudang biar mobil damkar lancar masuk:',
    chatTextEn:
      'Please keep the east alley clear—empty lot fire near the storage shed and fire trucks need access:',
    sentTime: '14.08',
    shareUrlSample: 'https://petawarga-web.vercel.app/incidents/contoh-kebakaran',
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
  const ogMeta = isEn ? card.ogMetaEn : card.ogMetaId;
  const status = isEn ? card.statusEn : card.statusId;
  const ttl = isEn ? card.ttlEn : card.ttlId;
  const metric = isEn ? card.metricEn : card.metricId;
  const chatText = isEn ? card.chatTextEn : card.chatTextId;
  const label = isEn ? card.labelEn : card.labelId;

  const copyPayload = `${chatText}\n${card.shareUrlSample}`;

  async function handleCopyPreview(): Promise<void> {
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard) {
        await navigator.clipboard.writeText(copyPayload);
      }
      setCopied(true);
      toast.success(
        isEn ? 'Sample WhatsApp message copied.' : 'Contoh pesan WA disalin.',
      );
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    }
  }

  return (
    <div className="grid items-center gap-6 lg:grid-cols-[minmax(0,0.88fr)_minmax(0,1.12fr)] lg:gap-8">
      {/* Left: Category switcher + concise highlights + real CTA */}
      <div className="flex flex-col gap-5">
        <div
          role="tablist"
          aria-label={isEn ? 'Choose sample incident category' : 'Pilih contoh kategori insiden'}
          className="grid grid-cols-2 gap-2"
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
                className={`inline-flex min-h-[46px] items-center justify-center gap-2 rounded-[12px] border px-3.5 text-[14px] font-semibold transition-all sm:justify-start ${
                  active
                    ? 'border-primary bg-primary text-primary-foreground shadow-xs'
                    : 'border-border bg-background text-foreground hover:border-accent/40 hover:bg-accent-surface/60'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span className="truncate">{isEn ? item.labelEn : item.labelId}</span>
              </button>
            );
          })}
        </div>

        {/* Active scenario meta strip */}
        <div className="rounded-[16px] border border-border bg-background p-4">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[12px] font-semibold text-white"
              style={{ backgroundColor: card.color }}
            >
              <ActiveIcon className="h-3.5 w-3.5" />
              {label}
            </span>
            <span className="inline-flex items-center rounded-full bg-accent-surface px-2.5 py-0.5 text-[12px] font-semibold text-accent">
              {status}
            </span>
            <span className="text-[12.5px] font-medium text-muted-foreground">{ttl}</span>
          </div>

          <ul className="mt-3.5 space-y-2 text-[14px] leading-[1.55] text-foreground/85">
            <li className="flex items-start gap-2">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-accent" aria-hidden="true" />
              <span>
                {isEn
                  ? 'Map thumbnail appears automatically inside WhatsApp.'
                  : 'Gambar peta muncul otomatis saat link ditempel di WA.'}
              </span>
            </li>
            <li className="flex items-start gap-2">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-accent" aria-hidden="true" />
              <span>
                {isEn
                  ? 'Neighbors open the live map with zero login required.'
                  : 'Warga langsung bisa buka lokasi tanpa perlu daftar akun.'}
              </span>
            </li>
            <li className="flex items-start gap-2">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-accent" aria-hidden="true" />
              <span>
                {isEn
                  ? 'Private house notes and reporter names never show up.'
                  : 'Alamat rumah, catatan tetangga, dan nama pelapor tetap aman.'}
              </span>
            </li>
          </ul>
        </div>

        {/* Action row: real sign-up CTA + subtle copy sample */}
        <div className="flex flex-wrap items-center gap-3">
          <Link
            href="/register"
            className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-[12px] bg-primary px-5 text-[14.5px] font-semibold text-primary-foreground shadow-xs transition-opacity hover:opacity-90"
          >
            <span>{isEn ? 'Create map for your area' : 'Buat peta untuk wilayahmu'}</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
          <button
            type="button"
            onClick={() => {
              void handleCopyPreview();
            }}
            className="inline-flex min-h-[46px] items-center justify-center gap-1.5 rounded-[12px] border border-border bg-surface px-4 text-[13.5px] font-semibold text-muted-foreground transition-colors hover:bg-background hover:text-foreground"
          >
            {copied ? (
              <>
                <Check className="h-4 w-4 text-accent" aria-hidden="true" />
                <span>{isEn ? 'Copied' : 'Tersalin'}</span>
              </>
            ) : (
              <>
                <Copy className="h-4 w-4" aria-hidden="true" />
                <span>{isEn ? 'Copy sample text' : 'Salin contoh teks'}</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Right: Realistic WhatsApp Group Chat Mockup with OG Map Thumbnail inside bubble */}
      <div className="overflow-hidden rounded-[20px] border border-border bg-background shadow-xs">
        {/* Chat top bar */}
        <div className="flex items-center justify-between gap-2.5 border-b border-border bg-surface px-3.5 py-3 sm:px-4">
          <div className="flex min-w-0 items-center gap-2.5">
            <span
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-accent-surface text-[13px] font-bold text-accent"
              aria-hidden="true"
            >
              RT
            </span>
            <div className="min-w-0">
              <p className="truncate text-[14px] font-bold text-foreground">
                {isEn ? 'Neighborhood Chat' : 'Grup Warga RT'}
              </p>
              <p className="truncate text-[12px] text-muted-foreground">
                {isEn ? 'WhatsApp preview' : 'Preview di WhatsApp'}
              </p>
            </div>
          </div>
          <span className="hidden shrink-0 rounded-full bg-accent-surface px-2.5 py-0.5 text-[12px] font-semibold text-accent min-[400px]:inline-flex">
            {isEn ? 'No home data' : 'Tanpa data rumah'}
          </span>
        </div>

        {/* Chat wallpaper canvas + outgoing message bubble */}
        <div className="bg-accent-surface/35 p-4 sm:p-5">
          <div className="ml-auto max-w-[460px] rounded-[16px] rounded-tr-[4px] border border-accent/25 bg-surface p-2.5 shadow-xs sm:p-3">
            {/* Automatic OpenGraph Card with Street-Map Thumbnail (matches D37 real feature) */}
            <div className="overflow-hidden rounded-[12px] border border-border bg-background">
              <div className="relative aspect-[16/8.2] w-full overflow-hidden bg-[#ECEFE8]">
                <svg
                  viewBox="0 0 480 246"
                  role="img"
                  aria-label={isEn ? `Map preview for ${title}` : `Gambar peta untuk ${title}`}
                  className="h-full w-full"
                  preserveAspectRatio="xMidYMid slice"
                >
                  <rect width="480" height="246" fill="#EEF1EA" />
                  {/* Subtle green park / field blocks */}
                  <rect x="18" y="18" width="118" height="72" rx="10" fill="#DCE8D5" />
                  <rect x="336" y="156" width="128" height="74" rx="10" fill="#DCE8D5" />
                  {/* River */}
                  <path
                    d="M-10 74 Q145 52 278 82 T490 62"
                    fill="none"
                    stroke="#B4DAF0"
                    strokeWidth="22"
                  />
                  {/* Neutral street grid */}
                  <rect x="0" y="144" width="480" height="18" fill="#FFFFFF" />
                  <rect x="224" y="0" width="18" height="246" fill="#FFFFFF" />
                  <rect x="0" y="144" width="480" height="18" fill="none" stroke="#DDE2DA" strokeWidth="1" />
                  <rect x="224" y="0" width="18" height="246" fill="none" stroke="#DDE2DA" strokeWidth="1" />
                  <path d="M98 162 L98 246 M366 0 L366 144" stroke="#FFFFFF" strokeWidth="10" />
                  {/* Anonymous neutral building footprints (no labels/addresses) */}
                  {[
                    [44, 108, 36, 24],
                    [92, 106, 42, 26],
                    [154, 108, 48, 24],
                    [264, 106, 46, 26],
                    [322, 108, 34, 24],
                    [116, 178, 46, 28],
                    [262, 178, 52, 28],
                    [40, 178, 42, 26],
                  ].map(([x, y, w, h], idx) => (
                    <rect key={idx} x={x} y={y} width={w} height={h} rx="4" fill="#D9DDD5" />
                  ))}

                  {/* Incident overlay per category */}
                  {card.id === 'flood' && (
                    <g>
                      <polygon
                        points="132,124 294,118 304,196 142,202"
                        fill="#B45333"
                        fillOpacity="0.3"
                        stroke="#B45333"
                        strokeWidth="3"
                      />
                      <circle cx="218" cy="158" r="18" fill="#B45333" fillOpacity="0.2" />
                      <circle cx="218" cy="158" r="9.5" fill="#B45333" stroke="#FFFFFF" strokeWidth="3" />
                    </g>
                  )}
                  {card.id === 'bridge' && (
                    <g>
                      <line
                        x1="233"
                        y1="38"
                        x2="233"
                        y2="114"
                        stroke="#FFFFFF"
                        strokeWidth="14"
                        strokeLinecap="round"
                      />
                      <line
                        x1="233"
                        y1="38"
                        x2="233"
                        y2="114"
                        stroke="#B42318"
                        strokeWidth="6.5"
                        strokeDasharray="10 7"
                        strokeLinecap="round"
                      />
                      <circle cx="233" cy="76" r="10" fill="#B42318" stroke="#FFFFFF" strokeWidth="3" />
                    </g>
                  )}
                  {card.id === 'landslide' && (
                    <g>
                      <polygon
                        points="244,104 342,114 330,174 234,166"
                        fill="#965B17"
                        fillOpacity="0.34"
                        stroke="#965B17"
                        strokeWidth="3"
                      />
                      <circle cx="288" cy="140" r="9.5" fill="#965B17" stroke="#FFFFFF" strokeWidth="3" />
                    </g>
                  )}
                  {card.id === 'fire' && (
                    <g>
                      <circle cx="304" cy="130" r="32" fill="#C2410C" fillOpacity="0.2" />
                      <circle cx="304" cy="130" r="18" fill="#C2410C" fillOpacity="0.28" />
                      <circle cx="304" cy="130" r="10" fill="#C2410C" stroke="#FFFFFF" strokeWidth="3" />
                    </g>
                  )}
                </svg>

                {/* Crisp map overlay badges */}
                <span className="absolute top-2 left-2 rounded-full bg-surface/95 px-2.5 py-0.5 text-[12px] font-bold text-foreground shadow-xs">
                  PetaWarga
                </span>
                <span
                  className="absolute right-2 bottom-2 rounded-full px-2.5 py-0.5 text-[12px] font-semibold text-white shadow-xs"
                  style={{ backgroundColor: card.color }}
                >
                  {metric}
                </span>
              </div>

              {/* OG card title + metadata */}
              <div className="px-3.5 py-2.5">
                <p className="text-[14.5px] leading-snug font-bold text-foreground">{title}</p>
                <p className="mt-0.5 text-[12.5px] leading-relaxed text-muted-foreground">
                  {ogMeta}
                </p>
                <p className="mt-1 font-mono text-[12px] text-muted-foreground/90">
                  petawarga-web.vercel.app
                </p>
              </div>
            </div>

            {/* Natural human message + link + WA read receipt */}
            <div className="mt-2.5 px-1 text-[14px] leading-[1.55] text-foreground">
              <p>{chatText}</p>
              <p className="mt-1.5 break-all text-[13px] font-medium text-accent underline decoration-accent/40 underline-offset-2">
                {card.shareUrlSample}
              </p>
              <div className="mt-1 flex items-center justify-end gap-1 text-[12px] text-muted-foreground">
                <span>{card.sentTime}</span>
                <CheckCheck className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
