'use client';

import { Pause, Play } from 'lucide-react';
import { useState } from 'react';
import { MAP_STATUS_COLORS } from '@/lib/design-tokens';
import { useI18n } from '@/lib/i18n';
import {
  BrokenBridgeIcon,
  FloodWavePinIcon,
  NeighborPinIcon,
} from './landing-icons';

export type SceneMode = 'village' | 'incidents' | 'plan';

type DemoAlertStatus = 'REPORTED' | 'VERIFIED' | 'CLEARED';

interface DemoIncident {
  id: string;
  label: string;
  labelEn: string;
  status: DemoAlertStatus;
  statusLabel: string;
  statusLabelEn: string;
  note: string;
  noteEn: string;
  color: string;
}

interface DemoLot {
  id: string;
  label: string;
  labelEn: string;
  statusLabel: string;
  statusLabelEn: string;
  note: string;
  noteEn: string;
  color: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

const DEMO_INCIDENTS: DemoIncident[] = [
  {
    id: 'inc-flood',
    label: 'Genangan Gang Selatan (±45 cm)',
    labelEn: 'South Alley Flood (±45 cm)',
    status: 'VERIFIED',
    statusLabel: 'Terverifikasi',
    statusLabelEn: 'Verified',
    note: 'Tampil di tautan publik · aktif 48 jam · tanpa alamat rumah.',
    noteEn: 'Visible on public link · 48h TTL · zero private house addresses.',
    color: '#B45333',
  },
  {
    id: 'inc-bridge',
    label: 'Jembatan Kali Barat Putus',
    labelEn: 'West Creek Bridge Out',
    status: 'REPORTED',
    statusLabel: 'Dilaporkan',
    statusLabelEn: 'Reported',
    note: 'Masuk antrean pengurus · belum tayang di link publik sebelum dicek.',
    noteEn: 'In admin queue · hidden from public link until verified.',
    color: '#B42318',
  },
  {
    id: 'inc-tree',
    label: 'Pohon Tumbang Jalur Timur',
    labelEn: 'East Lane Fallen Tree',
    status: 'CLEARED',
    statusLabel: 'Selesai',
    statusLabelEn: 'Cleared',
    note: 'Akses sudah normal · keluar dari link publik, tersimpan di riwayat.',
    noteEn: 'Road reopened · removed from public link, kept in history.',
    color: '#176448',
  },
];

const DEMO_LOTS: DemoLot[] = [
  {
    id: 'lot-home',
    label: 'Rumah Anda (contoh)',
    labelEn: 'Your home (sample)',
    statusLabel: 'Rumah saya',
    statusLabelEn: 'My home',
    note: 'Titik awal untuk memetakan tetangga terdekat.',
    noteEn: 'Starting point to map nearby neighbors.',
    color: MAP_STATUS_COLORS.ownHomeOverlay,
    x: 92,
    y: 122,
    w: 76,
    h: 52,
  },
  {
    id: 'lot-known',
    label: 'Rumah sudut timur',
    labelEn: 'East corner house',
    statusLabel: 'Sudah dikenal',
    statusLabelEn: 'Known',
    note: 'Keluarga ramah dekat musala (ilustrasi).',
    noteEn: 'Friendly family near the prayer hall (illustration).',
    color: MAP_STATUS_COLORS.known,
    x: 196,
    y: 108,
    w: 84,
    h: 56,
  },
  {
    id: 'lot-partial',
    label: 'Rumah jalan tengah',
    labelEn: 'Middle lane house',
    statusLabel: 'Dikenal sebagian',
    statusLabelEn: 'Partial',
    note: 'Sering berpapasan saat pagi (ilustrasi).',
    noteEn: 'Often wave in the morning (illustration).',
    color: MAP_STATUS_COLORS.partial,
    x: 204,
    y: 192,
    w: 76,
    h: 52,
  },
  {
    id: 'lot-unknown',
    label: 'Rumah dekat sawah',
    labelEn: 'House by the field',
    statusLabel: 'Belum dikenal',
    statusLabelEn: 'Unknown',
    note: 'Belum sempat berkenalan (ilustrasi).',
    noteEn: 'Not yet introduced (illustration).',
    color: MAP_STATUS_COLORS.unknown,
    x: 96,
    y: 204,
    w: 70,
    h: 48,
  },
  {
    id: 'lot-candidate',
    label: 'Kandidat bangunan',
    labelEn: 'Building candidate',
    statusLabel: 'Belum diverifikasi',
    statusLabelEn: 'Unverified',
    note: 'Perlu dicek apakah rumah tinggal atau fasilitas.',
    noteEn: 'Check whether it is a residence or facility.',
    color: MAP_STATUS_COLORS.candidate,
    x: 304,
    y: 146,
    w: 62,
    h: 46,
  },
];

interface VillageSceneCardProps {
  mode?: SceneMode;
  onModeChange?: (mode: SceneMode) => void;
  compact?: boolean;
}

function statusPillClasses(status: DemoAlertStatus): string {
  if (status === 'VERIFIED') {
    return 'bg-[#FBF0EC] text-[#9C4428] border-[#B45333]/30 dark:bg-[#3A231B] dark:text-[#F0B7A0]';
  }
  if (status === 'REPORTED') {
    return 'bg-[#FEF4DF] text-[#8A5311] border-[#D97706]/30 dark:bg-[#332714] dark:text-[#F2CE84]';
  }
  return 'bg-accent-surface text-accent border-accent/25';
}

export default function VillageSceneCard({
  mode: controlledMode,
  onModeChange,
  compact = false,
}: VillageSceneCardProps) {
  const { locale } = useI18n();
  const isEn = locale === 'en';
  const [internalMode, setInternalMode] = useState<SceneMode>('village');
  const [paused, setPaused] = useState(false);
  const [selectedLotId, setSelectedLotId] = useState<string>(DEMO_LOTS[1]!.id);
  const [selectedIncidentId, setSelectedIncidentId] = useState<string>(DEMO_INCIDENTS[0]!.id);

  const mode = controlledMode ?? internalMode;
  const setMode = (next: SceneMode): void => {
    setInternalMode(next);
    onModeChange?.(next);
  };

  const selectedLot = DEMO_LOTS.find((l) => l.id === selectedLotId) ?? DEMO_LOTS[0]!;
  const selectedLotLabel = isEn ? selectedLot.labelEn : selectedLot.label;
  const selectedLotStatus = isEn ? selectedLot.statusLabelEn : selectedLot.statusLabel;
  const selectedLotNote = isEn ? selectedLot.noteEn : selectedLot.note;

  const selectedIncident =
    DEMO_INCIDENTS.find((i) => i.id === selectedIncidentId) ?? DEMO_INCIDENTS[0]!;
  const selectedIncidentLabel = isEn ? selectedIncident.labelEn : selectedIncident.label;
  const selectedIncidentStatus = isEn
    ? selectedIncident.statusLabelEn
    : selectedIncident.statusLabel;
  const selectedIncidentNote = isEn ? selectedIncident.noteEn : selectedIncident.note;

  return (
    <div
      data-paused={paused ? 'true' : 'false'}
      className={`relative w-full max-w-full overflow-hidden rounded-[22px] border border-[#E4DCCE] bg-[#CFE2C4] shadow-sm dark:border-border ${
        compact
          ? 'aspect-[4/3.2] min-h-[220px] sm:aspect-[4/3.1] sm:min-h-[300px]'
          : 'aspect-[4/3.2] min-h-[260px] sm:min-h-[350px] lg:min-h-[420px]'
      }`}
    >
      {/* Top floating switcher (Village view | Alerts | Plan) + Pause animation */}
      <div className="absolute inset-x-0 top-0 z-10 flex items-center justify-between gap-2 p-2.5 sm:p-4">
        <div
          className="inline-flex rounded-[12px] border border-border/80 bg-surface/95 p-1 shadow-sm"
          role="tablist"
          aria-label={isEn ? 'Choose illustration view' : 'Pilih tampilan ilustrasi'}
        >
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'village'}
            onClick={() => setMode('village')}
            className={`min-h-[34px] rounded-[8px] px-2.5 text-[11px] font-semibold whitespace-nowrap transition-colors sm:min-h-[36px] sm:px-3 sm:text-[12.5px] ${
              mode === 'village'
                ? 'bg-[#176448] text-white'
                : 'text-foreground hover:bg-accent-surface'
            }`}
          >
            {isEn ? 'Village view' : 'Suasana kampung'}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'incidents'}
            onClick={() => setMode('incidents')}
            className={`min-h-[34px] rounded-[8px] px-2.5 text-[11px] font-semibold whitespace-nowrap transition-colors sm:min-h-[36px] sm:px-3 sm:text-[12.5px] ${
              mode === 'incidents'
                ? 'bg-[#B45333] text-white'
                : 'text-foreground hover:bg-[#FBF0EC] dark:hover:bg-[#3A231B]'
            }`}
          >
            {isEn ? 'Alerts' : 'Insiden'}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'plan'}
            onClick={() => setMode('plan')}
            className={`min-h-[34px] rounded-[8px] px-2.5 text-[11px] font-semibold whitespace-nowrap transition-colors sm:min-h-[36px] sm:px-3 sm:text-[12.5px] ${
              mode === 'plan'
                ? 'bg-[#176448] text-white'
                : 'text-foreground hover:bg-accent-surface'
            }`}
          >
            {isEn ? 'Plan' : 'Denah'}
          </button>
        </div>

        <button
          type="button"
          onClick={() => setPaused((p) => !p)}
          aria-label={
            paused
              ? isEn
                ? 'Play animation'
                : 'Putar animasi'
              : isEn
                ? 'Pause animation'
                : 'Jeda animasi'
          }
          title={
            paused
              ? isEn
                ? 'Play animation'
                : 'Putar animasi'
              : isEn
                ? 'Pause animation'
                : 'Jeda animasi'
          }
          className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] border border-border/90 bg-surface/95 text-foreground shadow-sm transition-colors hover:bg-accent-surface"
        >
          {paused ? (
            <Play className="h-4 w-4" aria-hidden="true" />
          ) : (
            <Pause className="h-4 w-4" aria-hidden="true" />
          )}
        </button>
      </div>

      {/* Mode 1: Isometric Village View (greeting bubble + live alert pin together) */}
      {mode === 'village' ? (
        <svg
          viewBox="0 0 460 320"
          role="img"
          aria-label={
            isEn
              ? 'Isometric village illustration showing neighbors greeting each other alongside a sample flood alert pin'
              : 'Ilustrasi kampung isometrik menampilkan warga saling menyapa sekaligus contoh pin insiden banjir'
          }
          className="absolute inset-0 h-full w-full"
          preserveAspectRatio="xMidYMid slice"
        >
          <defs>
            <linearGradient id="pw-sky" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#E6EFE0" />
              <stop offset="100%" stopColor="#CFE2C4" />
            </linearGradient>
          </defs>
          <rect width="460" height="320" fill="url(#pw-sky)" />

          {/* Sun & clouds */}
          <circle cx="372" cy="58" r="28" fill="#F2D88B" opacity="0.92" />
          <g className="pw-anim-drift" fill="#F8FBF4" opacity="0.78">
            <ellipse cx="110" cy="52" rx="26" ry="9" />
            <ellipse cx="128" cy="48" rx="16" ry="7" />
            <ellipse cx="290" cy="40" rx="22" ry="7" />
          </g>

          {/* Background misty hills */}
          <path d="M0 172 Q95 78 190 150 T395 142 L460 122 L460 320 L0 320 Z" fill="#B6CCA6" />
          <path d="M0 200 Q125 112 250 172 T460 150 L460 320 L0 320 Z" fill="#A6BE96" />

          {/* Distant birds */}
          <g
            stroke="#5D7759"
            strokeWidth="1.6"
            fill="none"
            strokeLinecap="round"
            className="pw-anim-float"
          >
            <path d="M276 62 q4 -4 8 0 q4 -4 8 0" />
            <path d="M298 54 q3 -3 6 0 q3 -3 6 0" />
            <path d="M312 68 q3 -3 6 0 q3 -3 6 0" />
          </g>

          {/* Isometric village diamond plot */}
          <polygon points="232,102 418,194 268,284 72,190" fill="#829D6B" />
          <polygon points="232,102 418,194 268,284 72,190" fill="none" stroke="#9AB484" strokeWidth="2" />
          <polygon points="72,190 268,284 268,298 72,204" fill="#6D855A" />
          <polygon points="268,284 418,194 418,208 268,298" fill="#5C744A" />

          {/* Rice field stripes */}
          <g opacity="0.55">
            <polygon points="104,194 148,170 196,194 152,218" fill="#9BB678" />
            <path d="M114 190 L156 211 M124 184 L166 205 M134 178 L176 199" stroke="#6E8C54" strokeWidth="1.5" />
            <polygon points="274,232 322,206 368,230 320,256" fill="#A5BF82" />
            <path d="M286 226 L332 248 M296 220 L342 242 M306 214 L352 236" stroke="#6E8C54" strokeWidth="1.5" />
          </g>

          {/* Village footpaths */}
          <polygon points="164,196 310,122 332,133 186,207" fill="#F2ECE0" />
          <polygon points="172,158 318,230 296,242 150,170" fill="#F2ECE0" />

          {/* House 1 */}
          <g transform="translate(152,96)">
            <polygon points="0,34 26,47 26,74 0,61" fill="#F5F0E4" />
            <polygon points="26,47 52,34 52,61 26,74" fill="#DFD7C6" />
            <polygon points="-5,36 26,18 57,36 26,52" fill="#B45333" />
            <polygon points="26,18 57,36 46,41 26,28" fill="#944126" />
            <rect x="8" y="45" width="7" height="10" rx="1" fill="#466253" />
            <rect x="34" y="47" width="8" height="14" rx="1" fill="#5D4230" />
          </g>

          {/* House 2 */}
          <g transform="translate(242,84)">
            <polygon points="0,34 26,47 26,74 0,61" fill="#F7F3E8" />
            <polygon points="26,47 52,34 52,61 26,74" fill="#E1DACA" />
            <polygon points="-5,36 26,18 57,36 26,52" fill="#BD6440" />
            <polygon points="26,18 57,36 46,41 26,28" fill="#984C2E" />
            <rect x="8" y="46" width="8" height="12" rx="1" fill="#5D4230" />
            <rect x="34" y="46" width="8" height="9" rx="1" fill="#466253" />
          </g>

          {/* House 3 */}
          <g transform="translate(254,132)">
            <polygon points="0,34 28,48 28,76 0,62" fill="#F5F0E4" />
            <polygon points="28,48 56,34 56,62 28,76" fill="#D9D1C0" />
            <polygon points="-6,36 28,16 62,36 28,53" fill="#A44D2F" />
            <polygon points="28,16 62,36 50,42 28,28" fill="#823B22" />
            <rect x="9" y="46" width="8" height="10" rx="1" fill="#466253" />
            <rect x="37" y="47" width="9" height="14" rx="1" fill="#5D4230" />
          </g>

          {/* House 4 */}
          <g transform="translate(174,158)">
            <polygon points="0,32 24,44 24,70 0,58" fill="#F4F0E5" />
            <polygon points="24,44 48,32 48,58 24,70" fill="#DCD5C4" />
            <polygon points="-5,34 24,18 53,34 24,48" fill="#B25B38" />
            <polygon points="24,18 53,34 42,39 24,28" fill="#8C4426" />
            <rect x="7" y="43" width="7" height="12" rx="1" fill="#5D4230" />
            <rect x="31" y="43" width="7" height="8" rx="1" fill="#466253" />
          </g>

          {/* Trees */}
          <g>
            {[
              [142, 166, 13],
              [224, 152, 11],
              [318, 174, 12],
              [286, 224, 12],
              [216, 232, 10],
              [344, 198, 10],
            ].map(([cx, cy, r], i) => (
              <g key={i}>
                <rect x={cx! - 2} y={cy! - 2} width="4" height="12" fill="#72553B" rx="1" />
                <circle cx={cx} cy={cy! - 8} r={r} fill="#5F8451" />
                <circle cx={cx! - 3} cy={cy! - 11} r={r! * 0.65} fill="#7CA368" />
              </g>
            ))}
          </g>

          {/* Walking neighbors + "Hai!" greeting bubble */}
          <g className="pw-anim-walk">
            <circle cx="222" cy="144" r="4" fill="#3B6EA5" />
            <rect x="219" y="148" width="6" height="9" rx="2" fill="#2A517D" />
          </g>
          <g className="pw-anim-walk-alt">
            <circle cx="272" cy="196" r="4" fill="#C96446" />
            <rect x="269" y="200" width="6" height="9" rx="2" fill="#9E472D" />
          </g>
          <g className="pw-anim-float">
            <rect x="198" y="110" width="44" height="18" rx="9" fill="#FFFFFF" opacity="0.96" />
            <text x="220" y="122" textAnchor="middle" fontSize="9.5" fontWeight="700" fill="#172E26">
              {isEn ? 'Hi!' : 'Hai!'}
            </text>
          </g>

          {/* Interactive Sample Alert Pin right on the village road */}
          <g
            role="button"
            tabIndex={0}
            aria-label={
              isEn
                ? 'Sample verified flood alert pin — switch to Alerts view'
                : 'Contoh pin banjir terverifikasi — buka tampilan Insiden'
            }
            onClick={() => setMode('incidents')}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                setMode('incidents');
              }
            }}
            className="cursor-pointer outline-none"
          >
            <ellipse cx="332" cy="142" rx="18" ry="10" fill="#B45333" fillOpacity="0.28" />
            <path
              d="M332 141 c-6-6-10-11-10-16 a10 10 0 1 1 20 0 c0 5-4 10-10 16Z"
              fill="#B45333"
              stroke="#FFFFFF"
              strokeWidth="2"
            />
            <circle cx="332" cy="125" r="3.5" fill="#FFFFFF" />
            <rect x="290" y="92" width="84" height="19" rx="9.5" fill="#FFFFFF" opacity="0.96" />
            <circle cx="301" cy="101.5" r="3.2" fill="#B45333" />
            <text x="336" y="105" textAnchor="middle" fontSize="8.5" fontWeight="700" fill="#9C4428">
              {isEn ? 'Flood · Verified' : 'Banjir · Valid'}
            </text>
          </g>
        </svg>
      ) : mode === 'incidents' ? (
        /* Mode 2: Interactive Alerts / Insiden View with Reported / Verified / Cleared pins */
        <svg
          viewBox="0 0 460 320"
          role="img"
          aria-label={
            isEn
              ? 'Interactive incident alert layer illustration with verified flood, reported bridge closure, and cleared fallen tree'
              : 'Ilustrasi layer insiden publik dengan banjir terverifikasi, laporan jembatan putus, dan pohon tumbang selesai'
          }
          className="absolute inset-0 h-full w-full"
          preserveAspectRatio="xMidYMid slice"
        >
          <rect width="460" height="320" fill="#F2EFE8" />
          {/* River & main lanes */}
          <path d="M0 104 Q160 84 285 112 T460 94" fill="none" stroke="#B7DBF2" strokeWidth="22" />
          <rect x="0" y="178" width="460" height="22" fill="#FFFFFF" />
          <rect x="210" y="0" width="22" height="320" fill="#FFFFFF" />
          {/* Neutral non-identifiable building blocks */}
          {[
            [68, 128, 42, 32],
            [124, 126, 48, 34],
            [258, 130, 52, 32],
            [334, 134, 46, 30],
            [264, 214, 54, 34],
          ].map(([x, y, w, h], idx) => (
            <rect key={idx} x={x} y={y} width={w} height={h} rx="5" fill="#DFDBD1" />
          ))}

          {/* Verified Flood Polygon */}
          <g
            role="button"
            tabIndex={0}
            aria-label={isEn ? 'Verified flood area sample' : 'Contoh area banjir terverifikasi'}
            onClick={() => setSelectedIncidentId('inc-flood')}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                setSelectedIncidentId('inc-flood');
              }
            }}
            className="cursor-pointer outline-none"
          >
            <polygon
              points="74,192 192,188 198,252 82,258"
              fill="#B45333"
              fillOpacity={selectedIncident.id === 'inc-flood' ? 0.38 : 0.24}
              stroke="#B45333"
              strokeWidth={selectedIncident.id === 'inc-flood' ? 3.5 : 2.2}
            />
            <circle cx="136" cy="222" r="9.5" fill="#B45333" stroke="#FFFFFF" strokeWidth="2.5" />
          </g>

          {/* Reported Bridge LineString */}
          <g
            role="button"
            tabIndex={0}
            aria-label={isEn ? 'Reported bridge closure sample' : 'Contoh laporan jembatan putus'}
            onClick={() => setSelectedIncidentId('inc-bridge')}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                setSelectedIncidentId('inc-bridge');
              }
            }}
            className="cursor-pointer outline-none"
          >
            <line x1="221" y1="74" x2="221" y2="148" stroke="#FFFFFF" strokeWidth="12" strokeLinecap="round" />
            <line
              x1="221"
              y1="74"
              x2="221"
              y2="148"
              stroke="#B42318"
              strokeWidth={selectedIncident.id === 'inc-bridge' ? 7 : 5}
              strokeDasharray="10 6"
              strokeLinecap="round"
            />
            <circle cx="221" cy="110" r="9.5" fill="#B42318" stroke="#FFFFFF" strokeWidth="2.5" />
          </g>

          {/* Cleared Fallen Tree Point */}
          <g
            role="button"
            tabIndex={0}
            aria-label={isEn ? 'Cleared fallen tree sample' : 'Contoh pohon tumbang selesai'}
            onClick={() => setSelectedIncidentId('inc-tree')}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                setSelectedIncidentId('inc-tree');
              }
            }}
            className="cursor-pointer outline-none"
          >
            <circle cx="348" cy="189" r="20" fill="#176448" fillOpacity="0.18" />
            <circle
              cx="348"
              cy="189"
              r={selectedIncident.id === 'inc-tree' ? 11 : 9}
              fill="#176448"
              stroke="#FFFFFF"
              strokeWidth="2.5"
            />
          </g>
        </svg>
      ) : (
        /* Mode 3: Interactive Private Plan / Denah View */
        <svg
          viewBox="0 0 460 320"
          role="img"
          aria-label={
            isEn
              ? 'Interactive neighborhood plan illustration'
              : 'Ilustrasi denah interaktif lingkungan yang bisa dipilih'
          }
          className="absolute inset-0 h-full w-full"
          preserveAspectRatio="xMidYMid slice"
        >
          <rect width="460" height="320" fill="#EDF3EC" />
          <rect x="0" y="168" width="460" height="22" fill="#FFFFFF" />
          <rect x="174" y="0" width="20" height="320" fill="#FFFFFF" />
          <path d="M0 179 H460 M184 0 V320" stroke="#D2DED3" strokeWidth="1.5" strokeDasharray="6 6" />

          {DEMO_LOTS.map((lot) => {
            const active = lot.id === selectedLot.id;
            const lotLabel = isEn ? lot.labelEn : lot.label;
            const lotStatus = isEn ? lot.statusLabelEn : lot.statusLabel;
            return (
              <g
                key={lot.id}
                role="button"
                tabIndex={0}
                aria-label={`${lotLabel} — ${lotStatus}`}
                onClick={() => setSelectedLotId(lot.id)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setSelectedLotId(lot.id);
                  }
                }}
                className="cursor-pointer outline-none"
              >
                <rect
                  x={lot.x}
                  y={lot.y}
                  width={lot.w}
                  height={lot.h}
                  rx="8"
                  fill={lot.color}
                  fillOpacity={active ? 0.92 : 0.72}
                  stroke={active ? '#143126' : '#FFFFFF'}
                  strokeWidth={active ? 3 : 2}
                />
                <text
                  x={lot.x + lot.w / 2}
                  y={lot.y + lot.h / 2 + 4}
                  textAnchor="middle"
                  fontSize="10"
                  fontWeight="600"
                  fill="#FFFFFF"
                >
                  {lotStatus.split(' ')[0]}
                </text>
              </g>
            );
          })}
        </svg>
      )}

      {/* Alerts mode status pills (Reported | Verified | Cleared) */}
      {mode === 'incidents' && (
        <div
          className="absolute inset-x-0 bottom-[74px] z-10 flex flex-wrap gap-1.5 px-2.5 sm:bottom-[84px] sm:px-4"
          aria-label={isEn ? 'Sample alert status filters' : 'Contoh status laporan insiden'}
        >
          {DEMO_INCIDENTS.map((item) => {
            const active = item.id === selectedIncident.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setSelectedIncidentId(item.id)}
                className={`inline-flex min-h-[28px] items-center gap-1 rounded-full border px-2.5 text-[10.5px] font-semibold shadow-xs transition-transform ${statusPillClasses(
                  item.status,
                )} ${active ? 'ring-2 ring-foreground/25' : 'opacity-85 hover:opacity-100'}`}
              >
                <span
                  className="h-1.5 w-1.5 rounded-full"
                  style={{ backgroundColor: item.color }}
                  aria-hidden="true"
                />
                {isEn ? item.statusLabelEn : item.statusLabel}
              </button>
            );
          })}
        </div>
      )}

      {/* Bottom floating info card + caption pill */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10 flex items-end justify-between gap-2 p-2.5 sm:p-4">
        <div className="flex min-w-0 flex-1 items-center gap-2 rounded-[14px] border border-border/80 bg-surface/95 px-2.5 py-2 shadow-sm sm:flex-initial sm:max-w-[74%] sm:gap-2.5 sm:px-3 sm:py-2.5">
          <span
            className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] sm:h-9 sm:w-9 ${
              mode === 'incidents'
                ? 'bg-[#FBF0EC] text-[#B45333] dark:bg-[#3A231B] dark:text-[#F0B7A0]'
                : 'bg-accent-surface text-accent'
            }`}
          >
            {mode === 'incidents' ? (
              selectedIncident.id === 'inc-bridge' ? (
                <BrokenBridgeIcon className="h-4.5 w-4.5" />
              ) : (
                <FloodWavePinIcon className="h-4.5 w-4.5" />
              )
            ) : (
              <NeighborPinIcon className="h-4.5 w-4.5" />
            )}
          </span>
          <div className="min-w-0">
            <p className="truncate text-[12px] font-semibold text-foreground sm:text-[13px]">
              {mode === 'village'
                ? isEn
                  ? 'Warm kampung, instant alerts'
                  : 'Saling sapa, saling jaga'
                : mode === 'plan'
                  ? selectedLotLabel
                  : selectedIncidentLabel}
            </p>
            <p className="truncate text-[11px] text-muted-foreground">
              {mode === 'village'
                ? isEn
                  ? 'Private homes + public hazard pins in one app.'
                  : 'Rumah privat + info insiden publik dalam satu peta.'
                : mode === 'plan'
                  ? `${selectedLotStatus} · ${selectedLotNote}`
                  : `${selectedIncidentStatus} · ${selectedIncidentNote}`}
            </p>
          </div>
        </div>
        <span className="hidden shrink-0 rounded-full border border-border/80 bg-surface/95 px-2.5 py-1 text-[11px] font-medium text-muted-foreground shadow-sm min-[420px]:inline-flex">
          {mode === 'village'
            ? isEn
              ? 'Village illustration'
              : 'Ilustrasi desa'
            : mode === 'plan'
              ? isEn
                ? 'Plan illustration'
                : 'Ilustrasi denah'
              : isEn
                ? 'Alerts illustration'
                : 'Ilustrasi insiden'}
        </span>
      </div>
    </div>
  );
}
