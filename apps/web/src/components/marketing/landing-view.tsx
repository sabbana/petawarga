'use client';

import { ArrowRight, ChevronDown, Clock, Map, ShieldCheck } from 'lucide-react';
import Link from 'next/link';
import { useRef, useState } from 'react';
import { BrandLogo } from '@/components/ui/brand-logo';
import { useI18n } from '@/lib/i18n';
import IncidentShareSimulator from './incident-share-simulator';
import {
  FloodWavePinIcon,
  NeighborPinIcon,
  PrivacyShieldLockIcon,
  ShareCardRadarIcon,
} from './landing-icons';
import PublicHeader from './public-header';
import VillageSceneCard, { type SceneMode } from './village-scene-card';

interface FaqItem {
  id: string;
  qId: string;
  aId: string;
  qEn: string;
  aEn: string;
}

const FAQ_ITEMS: FaqItem[] = [
  {
    id: 'faq-privacy',
    qId: 'Apakah alamat rumah & nama tetangga bisa dilihat orang luar?',
    aId: 'Tidak. Data hunian, nama keluarga, status perkenalan, dan catatan pribadi tersimpan di layer privat yang terpisah. Bahkan ketika Anda membuat tautan publik untuk banjir atau jalan putus, sistem tidak pernah menyertakan data rumah atau identitas warga.',
    qEn: 'Can outsiders see neighbor names or private home addresses?',
    aEn: 'No. Residential homes, family names, recognition status, and personal notes live on a strictly separate private layer. Even when you share a public alert link, zero home or resident data is ever included.',
  },
  {
    id: 'faq-who-reports',
    qId: 'Siapa saja yang bisa membuat pin kejadian darurat?',
    aId: 'Hanya anggota ruang kerja yang sudah masuk akun. Laporan dari Pemilik atau Admin langsung berstatus Terverifikasi, sedangkan laporan dari anggota lain (Editor/Pengamat) masuk antrean verifikasi dulu agar grup WA bebas hoaks.',
    qEn: 'Who can create emergency alert pins?',
    aEn: 'Only signed-in workspace members. Reports from Owners or Admins are automatically verified, while reports from other members go into a verification queue first to keep neighborhood chats free from hoaxes.',
  },
  {
    id: 'faq-share-link',
    qId: 'Bagaimana cara kerja link share ke WhatsApp, dan bisa dicabut?',
    aId: 'Pemilik ruang kerja dapat membuat tautan baca-saja berbatas waktu (24 jam, 7 hari, atau 30 hari) untuk dibagikan ke WA atau sosmed tanpa perlu login. Tautan bisa dicabut kapan saja dengan satu klik dan langsung nonaktif.',
    qEn: 'How do WhatsApp share links work, and can they be revoked?',
    aEn: 'Workspace owners can create expiring read-only links (24h, 7d, or 30d) that anyone can open without signing in. You can revoke any link in one click and it stops working immediately.',
  },
  {
    id: 'faq-ttl',
    qId: 'Apa yang terjadi saat banjir surut atau jalan sudah kembali normal?',
    aId: 'Setiap kategori insiden punya masa tayang otomatis (misalnya kebakaran 24 jam, banjir 48 jam, jembatan ambruk 30 hari) dan bisa ditandai Selesai kapan saja. Setelah selesai atau kedaluwarsa, laporan otomatis hilang dari tautan publik namun tetap tersimpan di riwayat internal untuk catatan titik rawan.',
    qEn: 'What happens once a flood clears or a road reopens?',
    aEn: 'Every incident category has a default active window (e.g., 24h for fire, 48h for flood, 30d for bridge collapse) and can be marked Resolved anytime. Resolved or expired alerts disappear from public links automatically while staying in your internal workspace history.',
  },
];

export default function LandingView() {
  const { locale, t } = useI18n();
  const isEn = locale === 'en';
  const [sceneMode, setSceneMode] = useState<SceneMode>('village');
  const [openFaqId, setOpenFaqId] = useState<string | null>(FAQ_ITEMS[0]!.id);
  const sceneRef = useRef<HTMLDivElement | null>(null);
  const alertsSectionRef = useRef<HTMLElement | null>(null);

  function handleJumpToAlerts(): void {
    setSceneMode('incidents');
    alertsSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function handleExplorePlan(): void {
    setSceneMode('plan');
    sceneRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  return (
    <div className="min-h-screen bg-[#F7F3EC] text-foreground dark:bg-background">
      {/* 1. Sticky Topbar */}
      <PublicHeader
        rightHref="/login"
        rightLabel={t('loginBtn')}
        showArrow
        sticky
        showQuickAlerts
      />

      <main className="mx-auto max-w-6xl space-y-6 px-3 py-5 sm:space-y-8 sm:px-6 sm:py-8">
        {/* 2. Hero Section */}
        <section className="overflow-hidden rounded-[24px] border border-[#E6DFD3] bg-surface px-5 py-7 shadow-xs dark:border-border sm:px-8 sm:py-11">
          <div className="grid grid-cols-1 items-center gap-8 lg:grid-cols-[minmax(0,0.92fr)_minmax(0,1.08fr)] lg:gap-11">
            <div className="min-w-0">
              <p className="inline-flex items-center gap-2 rounded-full border border-[#E6DFD3] bg-[#FBF8F3] px-3 py-1 text-[12px] font-semibold text-[#6E5A4F] dark:border-border dark:bg-background dark:text-muted-foreground">
                <span className="h-2 w-2 rounded-full bg-[#B45333]" aria-hidden="true" />
                {isEn ? 'Neighborhood map & live local alerts' : 'Peta kampung & info insiden warga'}
              </p>

              <h1 className="mt-4 text-[34px] leading-[1.08] font-bold tracking-[-0.03em] text-foreground sm:text-[46px]">
                {isEn ? (
                  <>
                    Know your neighbors,
                    <br />
                    <span className="text-[#B45333] dark:text-[#E2A288]">catch every alert.</span>
                  </>
                ) : (
                  <>
                    Kenal tetangga,
                    <br />
                    <span className="text-[#B45333] dark:text-[#E2A288]">sigap satu kampung.</span>
                  </>
                )}
              </h1>

              <p className="mt-4 max-w-lg text-[15px] leading-[1.65] text-muted-foreground">
                {isEn
                  ? 'Started for mapping neighbor homes around your block—now built for community readiness too. Keep house notes strictly private, and share verified flood or road-closure maps to WhatsApp in one tap.'
                  : 'Berawal dari peta untuk bantu pendatang baru kenal rumah tetangga di kampung, kini siap juga untuk info insiden sekitar. Catatan rumah tetap privat, sementara peta banjir atau akses putus siap dishare ke grup WA.'}
              </p>

              {/* Dual CTA */}
              <div className="mt-6 flex flex-wrap gap-3">
                <Link
                  href="/register"
                  className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-[12px] bg-[#B45333] px-6 text-[14px] font-semibold text-white shadow-xs transition-colors hover:bg-[#9C4428]"
                >
                  <span>{isEn ? 'Start mapping' : 'Mulai petakan'}</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
                <button
                  type="button"
                  onClick={handleJumpToAlerts}
                  className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-[12px] border border-[#D8D0C3] bg-[#FBF8F3] px-5 text-[14px] font-semibold text-foreground transition-colors hover:bg-[#F3ECE0] dark:border-border dark:bg-background dark:hover:bg-accent-surface"
                >
                  <FloodWavePinIcon className="h-4 w-4 text-[#B45333] dark:text-[#E2A288]" />
                  <span>{isEn ? 'View live alerts' : 'Lihat info insiden'}</span>
                </button>
              </div>

              {/* Quick plan link + Privacy reassurance */}
              <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-2 text-[12.5px] text-muted-foreground">
                <span className="inline-flex items-center gap-1.5">
                  <PrivacyShieldLockIcon className="h-4 w-4 shrink-0 text-[#176448] dark:text-accent" />
                  <span>
                    {isEn
                      ? 'Private homes stay private. Public alerts are opt-in.'
                      : 'Data rumah tetap privat. Info insiden publik hanya atas izin.'}{' '}
                    <Link href="/privacy" className="font-semibold text-accent hover:underline">
                      {t('landingPrivacyLink')}
                    </Link>
                  </span>
                </span>
                <button
                  type="button"
                  onClick={handleExplorePlan}
                  className="inline-flex items-center gap-1 font-semibold text-foreground/80 underline-offset-2 hover:text-accent hover:underline"
                >
                  <Map className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
                  <span>{t('landingCtaSecondary')}</span>
                </button>
              </div>
            </div>

            <div ref={sceneRef} className="min-w-0">
              <VillageSceneCard mode={sceneMode} onModeChange={setSceneMode} />
            </div>
          </div>
        </section>

        {/* 3. Dual-Value Strip (Kenal & Nyambung vs Gerak Cepat & Shareable) */}
        <section
          aria-label={isEn ? 'Two ways PetaWarga helps' : 'Dua manfaat utama PetaWarga'}
          className="grid gap-4 md:grid-cols-2"
        >
          <article className="rounded-[20px] border border-[#E6DFD3] bg-surface p-5 shadow-xs dark:border-border sm:p-6">
            <div className="flex items-start gap-4">
              <span className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-[14px] bg-accent-surface text-[#176448] dark:text-accent">
                <NeighborPinIcon className="h-6 w-6" />
              </span>
              <div className="min-w-0">
                <span className="inline-flex rounded-full bg-accent-surface px-2.5 py-0.5 text-[11px] font-semibold text-accent">
                  {isEn ? 'Private residential layer' : 'Layer hunian privat'}
                </span>
                <h2 className="mt-2 text-[19px] font-bold tracking-tight text-foreground">
                  {isEn ? 'Connect & remember' : 'Kenal & Nyambung'}
                </h2>
                <p className="mt-1.5 text-[13.5px] leading-relaxed text-muted-foreground">
                  {isEn
                    ? 'Just moved in or helping out as local youth/RT? Pin homes, shops, prayer halls, and remember family names at your own pace—without storing NIK or leaking private notes.'
                    : 'Baru pindah rumah, anak muda kampung, atau pengurus RT? Tandai rumah, warung, dan musala sambil pelan-pelan ingat nama keluarga tetangga—tanpa perlu data KTP dan catatan selalu privat.'}
                </p>
              </div>
            </div>
          </article>

          <article className="rounded-[20px] border border-[#E6DFD3] bg-surface p-5 shadow-xs dark:border-border sm:p-6">
            <div className="flex items-start gap-4">
              <span className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-[14px] bg-[#FBF0EC] text-[#B45333] dark:bg-[#3A231B] dark:text-[#F0B7A0]">
                <ShareCardRadarIcon className="h-6 w-6" />
              </span>
              <div className="min-w-0">
                <span className="inline-flex rounded-full bg-[#FBF0EC] px-2.5 py-0.5 text-[11px] font-semibold text-[#9C4428] dark:bg-[#3A231B] dark:text-[#F0B7A0]">
                  {isEn ? 'Public-ready alert layer' : 'Layer insiden siap share'}
                </span>
                <h2 className="mt-2 text-[19px] font-bold tracking-tight text-foreground">
                  {isEn ? 'Act fast & shareable' : 'Gerak Cepat & Shareable'}
                </h2>
                <p className="mt-1.5 text-[13.5px] leading-relaxed text-muted-foreground">
                  {isEn
                    ? 'Heavy rain, flooded alley, or broken bridge? Draw the affected spot once and drop a clean map link into WhatsApp, IG, or X—so neighbors instantly see where to detour.'
                    : 'Hujan deras, gang banjir, atau jembatan putus? Gambar titik atau area terdampak sekali saja lalu bagikan satu link peta ke grup WA, IG, atau X—biar warga langsung paham jalur alternatif.'}
                </p>
              </div>
            </div>
          </article>
        </section>

        {/* 4. Interactive Incident & Share Preview */}
        <section
          id="info-insiden"
          ref={alertsSectionRef}
          aria-labelledby="sim-heading"
          className="scroll-mt-20 rounded-[24px] border border-[#E6DFD3] bg-surface px-5 py-7 shadow-xs dark:border-border sm:px-8 sm:py-9"
        >
          <div className="mb-5 max-w-2xl">
            <p className="text-[12px] font-semibold tracking-wide text-[#B45333] uppercase dark:text-[#E2A288]">
              {isEn ? 'Interactive preview' : 'Coba simulasi langsung'}
            </p>
            <h2
              id="sim-heading"
              className="mt-1 text-[24px] leading-tight font-bold tracking-tight text-foreground sm:text-[28px]"
            >
              {isEn
                ? 'See what gets shared—and what stays protected'
                : 'Lihat tampilan insiden & snapshot aman untuk WA'}
            </h2>
            <p className="mt-2 text-[14px] leading-relaxed text-muted-foreground">
              {isEn
                ? 'Switch categories below to inspect how PetaWarga packages verified incident alerts for public sharing without exposing private home addresses.'
                : 'Pilih kategori di bawah untuk melihat bagaimana PetaWarga merangkum lokasi, status, dan masa tayang insiden agar siap dibagikan tanpa membocorkan data rumah warga.'}
            </p>
          </div>

          <IncidentShareSimulator />
        </section>

        {/* 5. How It Works (3 crisp steps) */}
        <section
          id="cara-kerja"
          aria-labelledby="how-heading"
          className="scroll-mt-20 rounded-[24px] border border-[#E6DFD3] bg-surface px-5 py-7 shadow-xs dark:border-border sm:px-8 sm:py-9"
        >
          <div className="max-w-xl">
            <p className="text-[12px] font-semibold tracking-wide text-accent uppercase">
              {t('howItWorks')}
            </p>
            <h2
              id="how-heading"
              className="mt-1 text-[24px] font-bold tracking-tight text-foreground sm:text-[26px]"
            >
              {isEn ? 'Three quick steps, zero bureaucracy' : 'Tiga langkah ringkas, tanpa ribet'}
            </h2>
          </div>

          <ol className="mt-6 grid gap-4 md:grid-cols-3">
            {[
              {
                num: '01',
                title: isEn ? 'Pin an area or house' : 'Tandai area atau rumah',
                body: isEn
                  ? 'Drop a point, draw a flooded zone, trace a blocked road, or map neighborhood homes and local facilities on mobile.'
                  : 'Tandai titik, gambar poligon genangan, tarik garis jalan putus, atau petakan rumah & fasilitas lingkungan langsung dari HP.',
                Icon: NeighborPinIcon,
              },
              {
                num: '02',
                title: isEn ? 'Verify & set status' : 'Verifikasi & beri status',
                body: isEn
                  ? 'Owners and admins confirm reports (Reported → Verified → Cleared) with automatic expiry so stale alerts clear out.'
                  : 'Pengurus mengecek laporan (Dilaporkan → Terverifikasi → Selesai) lengkap dengan masa tayang otomatis agar info tetap akurat.',
                Icon: FloodWavePinIcon,
              },
              {
                num: '03',
                title: isEn ? 'Share a safe snapshot' : 'Bagikan snapshot aman',
                body: isEn
                  ? 'Send one read-only map link to WhatsApp or social media with a crisp map card—and revoke it anytime in one tap.'
                  : 'Kirim satu tautan baca-saja ke grup WA atau sosmed lengkap dengan preview peta—dan bisa dicabut kapan saja dengan satu klik.',
                Icon: ShareCardRadarIcon,
              },
            ].map((step) => {
              const Icon = step.Icon;
              return (
                <li
                  key={step.num}
                  className="flex flex-col gap-3 rounded-[16px] border border-[#EAE3D7] bg-[#FBF8F3] p-5 dark:border-border dark:bg-background"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[13px] font-bold text-[#B45333] dark:text-[#E2A288]">
                      {step.num}
                    </span>
                    <span className="inline-flex h-9 w-9 items-center justify-center rounded-[10px] bg-surface text-accent shadow-2xs">
                      <Icon className="h-5 w-5" />
                    </span>
                  </div>
                  <h3 className="text-[16px] font-bold text-foreground">{step.title}</h3>
                  <p className="text-[13.5px] leading-relaxed text-muted-foreground">{step.body}</p>
                </li>
              );
            })}
          </ol>
        </section>

        {/* 6. Trust & Privacy Architecture */}
        <section
          aria-labelledby="trust-heading"
          className="rounded-[24px] border border-[#E6DFD3] bg-[#172E26] px-5 py-7 text-[#F3F7F4] shadow-xs sm:px-8 sm:py-9"
        >
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="max-w-2xl">
              <p className="inline-flex items-center gap-1.5 text-[12px] font-semibold tracking-wide text-[#90D8B0] uppercase">
                <PrivacyShieldLockIcon className="h-4 w-4" />
                {isEn ? 'Trust & privacy architecture' : 'Arsitektur privasi & keamanan data'}
              </p>
              <h2
                id="trust-heading"
                className="mt-1.5 text-[24px] font-bold tracking-tight text-white sm:text-[28px]"
              >
                {isEn
                  ? 'Two separate layers by design—not just a checkbox'
                  : 'Dua layer terpisah sejak awal, bukan sekadar pengaturan'}
              </h2>
            </div>
            <Link
              href="/privacy"
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-[10px] border border-white/20 bg-white/10 px-4 text-[12.5px] font-semibold text-white transition-colors hover:bg-white/15"
            >
              <span>{isEn ? 'Read privacy notice' : 'Baca pemberitahuan privasi'}</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>

          <div className="mt-6 grid gap-4 md:grid-cols-2">
            {/* Layer 1: Private */}
            <div className="rounded-[18px] border border-white/15 bg-white/6 p-5">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#90D8B0]/20 px-3 py-1 text-[11px] font-semibold text-[#A8E6C3]">
                  <PrivacyShieldLockIcon className="h-3.5 w-3.5" />
                  {isEn ? 'Layer 1 · Strictly Private' : 'Layer 1 · Privat & Terbatas'}
                </span>
                <span className="font-mono text-[11px] text-white/65">default-deny</span>
              </div>
              <h3 className="mt-3 text-[17px] font-bold text-white">
                {isEn ? 'Homes, Households & Personal Notes' : 'Hunian Warga, Keluarga & Catatan Pribadi'}
              </h3>
              <ul className="mt-3 space-y-2 text-[13px] text-[#D2E2D9]">
                <li className="flex items-start gap-2">
                  <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#90D8B0]" aria-hidden="true" />
                  <span>
                    {isEn
                      ? 'Personal notes, recognition status, and your own home marker belong strictly to your account—even workspace owners cannot see them.'
                      : 'Catatan pribadi, status kenal, dan tanda rumah sendiri hanya bisa dilihat akun Anda—bahkan pemilik ruang kerja tidak bisa membacanya.'}
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#90D8B0]" aria-hidden="true" />
                  <span>
                    {isEn
                      ? 'No national IDs (NIK/KK) or phone numbers required. Shared mode stays closed by default until you explicitly grant per-record access.'
                      : 'Tidak mewajibkan NIK, KK, atau nomor HP. Mode Berbagi tetap tertutup secara bawaan sampai izin per data diberikan secara eksplisit.'}
                  </span>
                </li>
              </ul>
            </div>

            {/* Layer 2: Public Incident */}
            <div className="rounded-[18px] border border-[#E2A288]/30 bg-[#B45333]/18 p-5">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#B45333] px-3 py-1 text-[11px] font-semibold text-white">
                  <ShareCardRadarIcon className="h-3.5 w-3.5" />
                  {isEn ? 'Layer 2 · Public-Ready (Opt-in)' : 'Layer 2 · Publik Opt-in'}
                </span>
                <span className="font-mono text-[11px] text-[#F5C6B3]">noindex · TTL</span>
              </div>
              <h3 className="mt-3 text-[17px] font-bold text-white">
                {isEn ? 'Verified Incidents & Expiring Share Links' : 'Laporan Insiden Terverifikasi & Masa Tayang'}
              </h3>
              <ul className="mt-3 space-y-2 text-[13px] text-[#F6E5DE]">
                <li className="flex items-start gap-2">
                  <Clock className="mt-0.5 h-4 w-4 shrink-0 text-[#F0B7A0]" aria-hidden="true" />
                  <span>
                    {isEn
                      ? 'Category-based TTL (24h–30d) + manual resolve. Expired alerts leave public view automatically while staying in internal history.'
                      : 'Masa berlaku otomatis per kategori (24 jam–30 hari) & bisa ditandai Selesai. Laporan kedaluwarsa otomatis hilang dari publik.'}
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#F0B7A0]" aria-hidden="true" />
                  <span>
                    {isEn
                      ? 'Anti-hoax admin verification, EXIF/GPS stripped from photos (opt-in only), revocable links, and zero reporter identity exposed.'
                      : 'Moderasi pengurus anti-hoaks, metadata EXIF/GPS foto dihapus otomatis (tampil publik hanya jika opt-in), link bisa dicabut instan.'}
                  </span>
                </li>
              </ul>
            </div>
          </div>
        </section>

        {/* 7. FAQ Accordion */}
        <section
          id="faq"
          aria-labelledby="faq-heading"
          className="scroll-mt-20 rounded-[24px] border border-[#E6DFD3] bg-surface px-5 py-7 shadow-xs dark:border-border sm:px-8 sm:py-9"
        >
          <div className="max-w-xl">
            <p className="text-[12px] font-semibold tracking-wide text-accent uppercase">FAQ</p>
            <h2
              id="faq-heading"
              className="mt-1 text-[24px] font-bold tracking-tight text-foreground sm:text-[26px]"
            >
              {isEn ? 'Common questions about privacy & alerts' : 'Pertanyaan yang sering ditanyakan'}
            </h2>
          </div>

          <div className="mt-5 divide-y divide-border rounded-[16px] border border-[#EAE3D7] bg-[#FBF8F3] dark:border-border dark:bg-background">
            {FAQ_ITEMS.map((item) => {
              const isOpen = openFaqId === item.id;
              const panelId = `${item.id}-panel`;
              return (
                <div key={item.id}>
                  <h3>
                    <button
                      type="button"
                      aria-expanded={isOpen}
                      aria-controls={panelId}
                      onClick={() => setOpenFaqId(isOpen ? null : item.id)}
                      className="flex min-h-[54px] w-full items-center justify-between gap-4 px-4 py-3.5 text-left text-[14px] font-semibold text-foreground transition-colors hover:text-accent sm:px-5"
                    >
                      <span>{isEn ? item.qEn : item.qId}</span>
                      <ChevronDown
                        className={`h-4 w-4 shrink-0 text-muted-foreground transition-transform duration-200 ${
                          isOpen ? 'rotate-180 text-accent' : ''
                        }`}
                        aria-hidden="true"
                      />
                    </button>
                  </h3>
                  {isOpen && (
                    <div
                      id={panelId}
                      className="px-4 pb-4 text-[13.5px] leading-relaxed text-muted-foreground sm:px-5"
                    >
                      {isEn ? item.aEn : item.aId}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        {/* 8. Footer */}
        <footer className="rounded-[24px] border border-[#E6DFD3] bg-surface px-5 py-7 shadow-xs dark:border-border sm:px-8">
          <div className="flex flex-col justify-between gap-6 sm:flex-row sm:items-center">
            <div className="max-w-md space-y-2.5">
              <BrandLogo size="md" />
              <p className="text-[13px] leading-relaxed text-muted-foreground">
                {isEn
                  ? 'A community-first neighborhood GIS web app: keep residential maps private and share verified local alerts clearly when it matters.'
                  : 'Aplikasi peta komunitas berbasis web: bantu warga mengenal lingkungan secara privat dan berbagi info kejadian sekitar secara cepat dan aman.'}
              </p>
              <div className="inline-flex items-center gap-2 rounded-full border border-border bg-background px-3 py-1 text-[11.5px] font-medium text-muted-foreground">
                <span className="h-2 w-2 rounded-full bg-[#22815C]" aria-hidden="true" />
                <span>
                  {isEn
                    ? 'Private-by-default · Mobile-first Web & PWA'
                    : 'Privat secara bawaan · Web Mobile-First & PWA'}
                </span>
              </div>
            </div>

            <div className="flex flex-col items-start gap-3 sm:items-end">
              <Link
                href="/register"
                className="inline-flex min-h-[44px] items-center gap-2 rounded-[12px] bg-[#B45333] px-5 text-[13.5px] font-semibold text-white transition-colors hover:bg-[#9C4428]"
              >
                <span>{isEn ? 'Create your neighborhood map' : 'Buat peta lingkunganmu'}</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
              <nav
                aria-label={isEn ? 'Footer links' : 'Tautan footer'}
                className="flex flex-wrap gap-x-4 gap-y-2 text-[12.5px] font-medium text-muted-foreground"
              >
                <Link href="/privacy" className="hover:text-foreground">
                  {t('landingPrivacyLink')}
                </Link>
                <Link href="/#info-insiden" className="hover:text-foreground">
                  {isEn ? 'Alert preview' : 'Simulasi insiden'}
                </Link>
                <Link href="/#cara-kerja" className="hover:text-foreground">
                  {t('howItWorks')}
                </Link>
                <Link href="/#faq" className="hover:text-foreground">
                  FAQ
                </Link>
                <Link href="/login" className="hover:text-foreground">
                  {t('loginBtn')}
                </Link>
              </nav>
            </div>
          </div>
        </footer>
      </main>
    </div>
  );
}
