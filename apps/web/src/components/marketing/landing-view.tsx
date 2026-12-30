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
    aId: 'Tidak. Catatan rumah, nama keluarga, dan status perkenalan tersimpan di layer privat yang terpisah. Waktu kamu membagikan link banjir atau jalan putus ke grup WA, sistem tidak pernah menyertakan data rumah atau identitas warga.',
    qEn: 'Can outsiders see neighbor names or private home addresses?',
    aEn: 'No. Home notes, family names, and recognition status stay on a separate private layer. When you share a flood or road-closure link to WhatsApp, zero home or resident data is ever included.',
  },
  {
    id: 'faq-who-reports',
    qId: 'Siapa saja yang bisa menandai kejadian darurat?',
    aId: 'Hanya anggota ruang kerja yang sudah masuk akun. Laporan dari pemilik atau admin langsung berstatus Terverifikasi, sedangkan laporan dari anggota lain masuk antrean pengecekan dulu supaya grup WA bebas hoaks.',
    qEn: 'Who can post emergency alert pins?',
    aEn: 'Only signed-in workspace members. Reports from owners or admins go live as Verified right away, while reports from other members wait for a quick check first so group chats stay hoax-free.',
  },
  {
    id: 'faq-share-link',
    qId: 'Bagaimana cara kerja link share ke WhatsApp, dan bisa dimatikan?',
    aId: 'Pemilik ruang kerja bisa bikin link peta berbatas waktu (24 jam, 7 hari, atau 30 hari) yang langsung bisa dibuka warga tanpa login. Kalau sudah tidak perlu, link bisa dicabut dalam satu klik dan langsung tidak aktif.',
    qEn: 'How do WhatsApp share links work, and can they be turned off?',
    aEn: 'Workspace owners can create expiring map links (24h, 7d, or 30d) that anyone can open without signing in. Whenever you are done, revoke the link in one click and it stops working immediately.',
  },
  {
    id: 'faq-ttl',
    qId: 'Apa yang terjadi kalau banjir sudah surut atau jalan sudah normal?',
    aId: 'Setiap kategori punya masa aktif otomatis (misalnya kebakaran 24 jam, banjir 48 jam, jembatan ambruk 30 hari) dan bisa ditandai Selesai kapan saja. Setelah selesai atau habis waktunya, laporan otomatis hilang dari link publik tapi tetap tersimpan di riwayat internal.',
    qEn: 'What happens once a flood clears or a road reopens?',
    aEn: 'Each category has a built-in active window (24h for fire, 48h for flood, 30d for bridge collapse) and can be marked Resolved anytime. Resolved or expired alerts drop off public links automatically while staying in your private history.',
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
    <div className="min-h-screen bg-background text-foreground">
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
        <section className="overflow-hidden rounded-[24px] border border-border bg-surface px-5 py-7 shadow-xs sm:px-8 sm:py-11">
          <div className="grid grid-cols-1 items-center gap-8 lg:grid-cols-[minmax(0,0.92fr)_minmax(0,1.08fr)] lg:gap-11">
            <div className="min-w-0">
              <p className="inline-flex items-center gap-2 rounded-full border border-border bg-background px-3.5 py-1 text-[13px] font-semibold text-muted-foreground">
                <span className="h-2 w-2 rounded-full bg-accent" aria-hidden="true" />
                {isEn ? 'Neighborhood map & local alerts' : 'Peta tetangga & info sekitar'}
              </p>

              <h1 className="mt-4 text-[36px] leading-[1.1] font-bold tracking-[-0.03em] text-foreground sm:text-[48px]">
                {isEn ? (
                  <>
                    Know your neighbors,
                    <br />
                    <span className="text-accent">stay ahead of alerts.</span>
                  </>
                ) : (
                  <>
                    Kenal tetangga,
                    <br />
                    <span className="text-accent">sigap satu kampung.</span>
                  </>
                )}
              </h1>

              <p className="mt-4 max-w-lg text-[16px] leading-[1.65] text-muted-foreground sm:text-[17px]">
                {isEn
                  ? 'Remember who lives next door, and warn your block fast when floods or roadblocks hit. House notes stay private; verified alerts share to WhatsApp in one tap.'
                  : 'Biar makin kenal sama tetangga sekitar, sekaligus cepat kabari warga kalau ada banjir atau jalan putus. Catatan rumah tetap privat, info darurat tinggal share ke grup WA.'}
              </p>

              {/* Dual CTA */}
              <div className="mt-6 flex flex-wrap gap-3">
                <Link
                  href="/register"
                  className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-[12px] bg-primary px-6 text-[15px] font-semibold text-primary-foreground shadow-xs transition-opacity hover:opacity-90"
                >
                  <span>{isEn ? 'Start mapping' : 'Mulai petakan'}</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
                <button
                  type="button"
                  onClick={handleJumpToAlerts}
                  className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-[12px] border border-border bg-background px-5 text-[15px] font-semibold text-foreground transition-colors hover:bg-accent-surface"
                >
                  <FloodWavePinIcon className="h-4 w-4 text-destructive" />
                  <span>{isEn ? 'See alert preview' : 'Lihat contoh insiden'}</span>
                </button>
              </div>

              {/* Quick plan link + Privacy reassurance */}
              <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-2 text-[13.5px] leading-relaxed text-muted-foreground">
                <span className="inline-flex items-center gap-1.5">
                  <PrivacyShieldLockIcon className="h-4 w-4 shrink-0 text-accent" />
                  <span>
                    {isEn
                      ? 'Home data never leaks. Public links only go live when you turn them on.'
                      : 'Data rumah tidak pernah ikut ke-share. Link publik cuma aktif kalau kamu izinkan.'}{' '}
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

        {/* 3. Dual-Value Strip */}
        <section
          aria-label={isEn ? 'Two ways PetaWarga helps' : 'Dua manfaat utama PetaWarga'}
          className="grid gap-4 md:grid-cols-2"
        >
          <article className="rounded-[20px] border border-border bg-surface p-5 shadow-xs sm:p-6">
            <div className="flex items-start gap-4">
              <span className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-[14px] bg-accent-surface text-accent">
                <NeighborPinIcon className="h-6 w-6" />
              </span>
              <div className="min-w-0">
                <span className="inline-flex rounded-full bg-accent-surface px-3 py-0.5 text-[12px] font-semibold text-accent">
                  {isEn ? 'Private map' : 'Peta privat'}
                </span>
                <h2 className="mt-2.5 text-[20px] font-bold tracking-tight text-foreground sm:text-[21px]">
                  {isEn ? 'Know your block' : 'Kenal lebih dekat'}
                </h2>
                <p className="mt-1.5 text-[14.5px] leading-[1.6] text-muted-foreground sm:text-[15px]">
                  {isEn
                    ? 'Just moved in or helping organize your street? Pin homes, shops, and local landmarks so names actually stick. No ID numbers needed, and your notes stay yours.'
                    : 'Baru pindah rumah atau aktif di lingkungan? Tandai rumah, warung, sampai musala biar tidak lupa nama tetangga. Tanpa data KTP, dan catatanmu cuma bisa dibaca kamu sendiri.'}
                </p>
              </div>
            </div>
          </article>

          <article className="rounded-[20px] border border-border bg-surface p-5 shadow-xs sm:p-6">
            <div className="flex items-start gap-4">
              <span className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-[14px] bg-destructive-surface text-destructive">
                <ShareCardRadarIcon className="h-6 w-6" />
              </span>
              <div className="min-w-0">
                <span className="inline-flex rounded-full bg-destructive-surface px-3 py-0.5 text-[12px] font-semibold text-destructive">
                  {isEn ? 'Share to WhatsApp' : 'Siap share ke WA'}
                </span>
                <h2 className="mt-2.5 text-[20px] font-bold tracking-tight text-foreground sm:text-[21px]">
                  {isEn ? 'Alert fast, show the exact spot' : 'Kabari cepat, jelas lokasinya'}
                </h2>
                <p className="mt-1.5 text-[14.5px] leading-[1.6] text-muted-foreground sm:text-[15px]">
                  {isEn
                    ? 'Flooded alley, fallen tree, or broken bridge? Mark the spot once and drop a clean map link into WhatsApp, IG, or X so neighbors immediately know where to detour.'
                    : 'Gang tergenang, pohon tumbang, atau jembatan putus? Tandai lokasinya sekali lalu kirim satu link peta ke grup WA, IG, atau X biar warga langsung tahu jalan memutar.'}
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
          className="scroll-mt-20 rounded-[24px] border border-border bg-surface px-5 py-7 shadow-xs sm:px-8 sm:py-9"
        >
          <div className="mb-6 max-w-2xl">
            <p className="text-[12.5px] font-semibold tracking-wide text-accent uppercase">
              {isEn ? 'WhatsApp preview' : 'Preview di grup WA'}
            </p>
            <h2
              id="sim-heading"
              className="mt-1.5 text-[24px] leading-[1.2] font-bold tracking-tight text-foreground sm:text-[30px]"
            >
              {isEn
                ? 'See how your alert link lands in group chat'
                : 'Begini tampilannya saat di-share ke grup WA'}
            </h2>
            <p className="mt-2 text-[15px] leading-[1.6] text-muted-foreground">
              {isEn
                ? 'Pick a category to see the exact map card neighbors get—clear spot, clear status, zero private home data.'
                : 'Pilih kategori di bawah untuk lihat kartu peta yang langsung muncul di chat warga. Jelas lokasinya, tanpa bocor data rumah.'}
            </p>
          </div>

          <IncidentShareSimulator />
        </section>

        {/* 5. How It Works (Editorial numbered stepper — zero card-in-card clutter) */}
        <section
          id="cara-kerja"
          aria-labelledby="how-heading"
          className="scroll-mt-20 rounded-[24px] border border-border bg-surface px-5 py-7 shadow-xs sm:px-8 sm:py-10"
        >
          <div className="max-w-xl">
            <p className="text-[12.5px] font-semibold tracking-wide text-accent uppercase">
              {t('howItWorks')}
            </p>
            <h2
              id="how-heading"
              className="mt-1.5 text-[24px] leading-[1.2] font-bold tracking-tight text-foreground sm:text-[28px]"
            >
              {isEn ? 'Three quick steps from your phone' : 'Cuma 3 langkah dari HP'}
            </h2>
          </div>

          <ol className="mt-7 grid gap-8 md:grid-cols-3 md:gap-8">
            {/* Step 1 */}
            <li className="relative pl-12 md:pl-0">
              <span
                aria-hidden="true"
                className="absolute top-10 -bottom-8 left-[17px] w-px bg-border md:hidden"
              />
              <div className="flex items-center gap-4">
                <span className="absolute top-0 left-0 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary text-[14px] font-bold text-primary-foreground shadow-2xs md:static">
                  1
                </span>
                <span aria-hidden="true" className="hidden h-px flex-1 bg-border md:block" />
              </div>
              <h3 className="text-[17px] leading-snug font-bold text-foreground md:mt-4 sm:text-[18px]">
                {isEn ? 'Pin it on the map' : 'Tandai di peta'}
              </h3>
              <p className="mt-2 text-[14.5px] leading-[1.6] text-muted-foreground">
                {isEn
                  ? 'Mark neighbor homes, outline a flooded alley, or trace a blocked road right where it happens.'
                  : 'Pin rumah tetangga, gambar area genangan, atau tandai jalan yang putus sesuai kondisi di lapangan.'}
              </p>
              <div className="mt-3.5 flex flex-wrap gap-1.5 text-[12px] font-medium text-muted-foreground">
                <span className="rounded-full border border-border bg-background px-2.5 py-0.5">
                  {isEn ? 'Homes' : 'Rumah'}
                </span>
                <span className="rounded-full border border-border bg-background px-2.5 py-0.5">
                  {isEn ? 'Floods' : 'Banjir'}
                </span>
                <span className="rounded-full border border-border bg-background px-2.5 py-0.5">
                  {isEn ? 'Roadblocks' : 'Jalan putus'}
                </span>
              </div>
            </li>

            {/* Step 2 */}
            <li className="relative pl-12 md:pl-0">
              <span
                aria-hidden="true"
                className="absolute top-10 -bottom-8 left-[17px] w-px bg-border md:hidden"
              />
              <div className="flex items-center gap-4">
                <span className="absolute top-0 left-0 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary text-[14px] font-bold text-primary-foreground shadow-2xs md:static">
                  2
                </span>
                <span aria-hidden="true" className="hidden h-px flex-1 bg-border md:block" />
              </div>
              <h3 className="text-[17px] leading-snug font-bold text-foreground md:mt-4 sm:text-[18px]">
                {isEn ? 'Verify & update status' : 'Cek & update status'}
              </h3>
              <p className="mt-2 text-[14.5px] leading-[1.6] text-muted-foreground">
                {isEn
                  ? 'Admins give reports a quick check so group chats stay hoax-free. Old alerts clear out automatically.'
                  : 'Pengurus cek laporan sebelum tayang biar grup WA bebas hoaks. Info lama otomatis hilang saat sudah aman.'}
              </p>
              <div className="mt-3.5 flex flex-wrap items-center gap-1.5 text-[12px] font-semibold">
                <span className="rounded-full bg-warning-surface px-2.5 py-0.5 text-warning-text">
                  {isEn ? 'Reported' : 'Dilaporkan'}
                </span>
                <span className="text-muted-foreground" aria-hidden="true">
                  →
                </span>
                <span className="rounded-full bg-destructive-surface px-2.5 py-0.5 text-destructive">
                  {isEn ? 'Verified' : 'Valid'}
                </span>
                <span className="text-muted-foreground" aria-hidden="true">
                  →
                </span>
                <span className="rounded-full bg-accent-surface px-2.5 py-0.5 text-accent">
                  {isEn ? 'Cleared' : 'Selesai'}
                </span>
              </div>
            </li>

            {/* Step 3 */}
            <li className="relative pl-12 md:pl-0">
              <div className="flex items-center gap-4">
                <span className="absolute top-0 left-0 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary text-[14px] font-bold text-primary-foreground shadow-2xs md:static">
                  3
                </span>
              </div>
              <h3 className="text-[17px] leading-snug font-bold text-foreground md:mt-4 sm:text-[18px]">
                {isEn ? 'Share one clean link' : 'Kirim link ke warga'}
              </h3>
              <p className="mt-2 text-[14.5px] leading-[1.6] text-muted-foreground">
                {isEn
                  ? 'Send a single link to WhatsApp or social media with a clear map preview. No sign-in needed to view.'
                  : 'Bagikan satu link dengan preview peta yang jelas. Warga tinggal buka tanpa login, dan bisa kamu matikan kapan saja.'}
              </p>
              <div className="mt-3.5 flex flex-wrap gap-1.5 text-[12px] font-medium text-muted-foreground">
                <span className="rounded-full border border-border bg-background px-2.5 py-0.5">
                  {isEn ? 'No login' : 'Tanpa login'}
                </span>
                <span className="rounded-full border border-border bg-background px-2.5 py-0.5">
                  {isEn ? 'Revoke anytime' : 'Bisa dicabut'}
                </span>
              </div>
            </li>
          </ol>
        </section>

        {/* 6. Trust & Privacy Boundary */}
        <section
          aria-labelledby="trust-heading"
          className="rounded-[24px] border border-border bg-surface px-5 py-7 shadow-xs sm:px-8 sm:py-9"
        >
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="max-w-2xl">
              <p className="inline-flex items-center gap-1.5 text-[12.5px] font-semibold tracking-wide text-accent uppercase">
                <PrivacyShieldLockIcon className="h-4 w-4" />
                {isEn ? 'Clear data boundary' : 'Batas data yang jelas'}
              </p>
              <h2
                id="trust-heading"
                className="mt-1.5 text-[24px] leading-[1.2] font-bold tracking-tight text-foreground sm:text-[30px]"
              >
                {isEn
                  ? 'Private homes and public alerts never mix'
                  : 'Peta rumah dan info publik memang dipisah total'}
              </h2>
            </div>
            <Link
              href="/privacy"
              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-[10px] border border-border bg-background px-4 text-[13.5px] font-semibold text-foreground transition-colors hover:bg-accent-surface"
            >
              <span>{isEn ? 'Read privacy details' : 'Baca rincian privasi'}</span>
              <ArrowRight className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
            </Link>
          </div>

          <div className="mt-6 grid gap-4 md:grid-cols-2">
            {/* Layer 1: Private */}
            <div className="rounded-[18px] border border-accent/25 bg-accent-surface/55 p-5 sm:p-6">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-surface px-3 py-1 text-[12px] font-semibold text-accent shadow-2xs">
                  <PrivacyShieldLockIcon className="h-3.5 w-3.5" />
                  {isEn ? 'Layer 1 · Private' : 'Layer 1 · Khusus Privat'}
                </span>
                <span className="text-[12px] font-medium text-muted-foreground">
                  {isEn ? 'Yours only' : 'Hanya untukmu'}
                </span>
              </div>
              <h3 className="mt-3.5 text-[18px] font-bold text-foreground">
                {isEn ? 'Homes, Families & Personal Notes' : 'Rumah Tetangga, Keluarga & Catatanmu'}
              </h3>
              <ul className="mt-3 space-y-2.5 text-[14.5px] leading-[1.6] text-foreground/85">
                <li className="flex items-start gap-2">
                  <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-accent" aria-hidden="true" />
                  <span>
                    {isEn
                      ? 'Your notes, recognition status, and own home pin belong strictly to your account. Even workspace owners cannot read them.'
                      : 'Catatan pribadi, status kenal, dan tanda rumah sendiri cuma bisa dibuka akunmu. Bahkan pemilik ruang kerja tidak bisa membacanya.'}
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-accent" aria-hidden="true" />
                  <span>
                    {isEn
                      ? 'No NIK, family card, or phone numbers required. Even in Shared mode, everything stays hidden until you choose to allow it.'
                      : 'Tidak perlu input NIK, KK, atau nomor HP. Kalau ruang kerja dibagikan ke tim RT, data rumah tetap tertutup kecuali kamu izinkan.'}
                  </span>
                </li>
              </ul>
            </div>

            {/* Layer 2: Public Incident */}
            <div className="rounded-[18px] border border-destructive/25 bg-destructive-surface/60 p-5 sm:p-6">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-surface px-3 py-1 text-[12px] font-semibold text-destructive shadow-2xs">
                  <ShareCardRadarIcon className="h-3.5 w-3.5" />
                  {isEn ? 'Layer 2 · Shareable Alerts' : 'Layer 2 · Info Publik'}
                </span>
                <span className="text-[12px] font-medium text-muted-foreground">
                  {isEn ? 'Auto-clears' : 'Hilang otomatis'}
                </span>
              </div>
              <h3 className="mt-3.5 text-[18px] font-bold text-foreground">
                {isEn ? 'Verified Alerts & Expiring Links' : 'Info Kejadian Valid & Masa Aktif Otomatis'}
              </h3>
              <ul className="mt-3 space-y-2.5 text-[14.5px] leading-[1.6] text-foreground/85">
                <li className="flex items-start gap-2">
                  <Clock className="mt-0.5 h-4 w-4 shrink-0 text-destructive" aria-hidden="true" />
                  <span>
                    {isEn
                      ? 'Alerts clear out automatically after 24h to 30d, or the moment you mark them Resolved. Old warnings never linger on public links.'
                      : 'Masa tayang otomatis 24 jam sampai 30 hari, atau langsung selesai saat keadaan aman. Info lama otomatis hilang dari link publik.'}
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-destructive" aria-hidden="true" />
                  <span>
                    {isEn
                      ? 'Admin check keeps hoaxes out, photo GPS metadata is stripped automatically, reporter names stay hidden, and links revoke in one tap.'
                      : 'Dicek pengurus biar bebas hoaks, lokasi GPS pada foto dibersihkan otomatis, nama pelapor dirahasiakan, dan link bisa dicabut kapan saja.'}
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
          className="scroll-mt-20 rounded-[24px] border border-border bg-surface px-5 py-7 shadow-xs sm:px-8 sm:py-9"
        >
          <div className="max-w-xl">
            <p className="text-[12.5px] font-semibold tracking-wide text-accent uppercase">FAQ</p>
            <h2
              id="faq-heading"
              className="mt-1.5 text-[24px] leading-[1.2] font-bold tracking-tight text-foreground sm:text-[28px]"
            >
              {isEn ? 'Quick answers before you start' : 'Pertanyaan yang sering muncul'}
            </h2>
          </div>

          <div className="mt-5 divide-y divide-border rounded-[16px] border border-border bg-background">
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
                      className="flex min-h-[56px] w-full items-center justify-between gap-4 px-4 py-4 text-left text-[15px] font-semibold text-foreground transition-colors hover:text-accent sm:px-5 sm:text-[16px]"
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
                      className="px-4 pb-4 text-[14.5px] leading-[1.65] text-muted-foreground sm:px-5 sm:text-[15px]"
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
        <footer className="rounded-[24px] border border-border bg-surface px-5 py-7 shadow-xs sm:px-8">
          <div className="flex flex-col justify-between gap-6 sm:flex-row sm:items-center">
            <div className="max-w-md space-y-2.5">
              <BrandLogo size="md" />
              <p className="text-[14px] leading-relaxed text-muted-foreground">
                {isEn
                  ? 'A neighborhood map for remembering neighbors privately and sharing verified local alerts when it matters.'
                  : 'Peta lingkungan untuk kenal tetangga secara privat dan berbagi info kondisi sekitar dengan cepat.'}
              </p>
              <div className="inline-flex items-center gap-2 rounded-full border border-border bg-background px-3 py-1 text-[12px] font-medium text-muted-foreground">
                <span className="h-2 w-2 rounded-full bg-accent" aria-hidden="true" />
                <span>
                  {isEn
                    ? 'Private by default · Works on mobile & desktop'
                    : 'Privat secara default · Jalan di browser HP & desktop'}
                </span>
              </div>
            </div>

            <div className="flex flex-col items-start gap-3 sm:items-end">
              <Link
                href="/register"
                className="inline-flex min-h-[46px] items-center gap-2 rounded-[12px] bg-primary px-5 text-[14.5px] font-semibold text-primary-foreground transition-opacity hover:opacity-90"
              >
                <span>{isEn ? 'Create your neighborhood map' : 'Buat peta lingkunganmu'}</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
              <nav
                aria-label={isEn ? 'Footer links' : 'Tautan footer'}
                className="flex flex-wrap gap-x-4 gap-y-2 text-[13.5px] font-medium text-muted-foreground"
              >
                <Link href="/privacy" className="hover:text-foreground">
                  {t('landingPrivacyLink')}
                </Link>
                <Link href="/#info-insiden" className="hover:text-foreground">
                  {isEn ? 'Alert preview' : 'Contoh insiden'}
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
