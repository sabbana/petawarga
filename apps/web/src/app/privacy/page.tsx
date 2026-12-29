'use client';

import Link from 'next/link';
import { useI18n } from '@/lib/i18n';

export default function PrivacyPage() {
  const { locale } = useI18n();
  const isEn = locale === 'en';

  return (
    <main className="mx-auto max-w-3xl px-4 py-8">
      <Link href="/workspaces" className="text-[13px] font-medium text-accent hover:underline">
        {isEn ? '← Back' : '← Kembali'}
      </Link>
      <h1 className="mt-2 text-[22px] font-semibold tracking-tight text-foreground sm:text-[24px]">
        {isEn
          ? 'Privacy Notice (Phase 1 — Personal POC)'
          : 'Pemberitahuan Privasi (Phase 1 — Personal POC)'}
      </h1>
      <p className="mt-2 text-[13px] text-muted-foreground">
        {isEn
          ? 'Internal POC version (2026-12-27). Formal legal review for Indonesia UU PDP (Law No. 27/2022) and OSM ODbL is required before any multi-user production or public rollout.'
          : 'Versi internal POC (2026-12-27). Review hukum formal UU PDP (UU No. 27/2022) dan OSM ODbL wajib diselesaikan sebelum Phase 2 atau akses multi-pengguna/publik.'}
      </p>

      <div className="mt-6 space-y-3 text-[13px] leading-relaxed text-foreground">
        <section className="rounded-[10px] border border-border bg-surface p-4">
          <h2 className="font-semibold text-foreground">
            {isEn ? '1. Data Processed & Scope' : '1. Data yang Diproses & Ruang Lingkup'}
          </h2>
          <p className="mt-1 text-muted-foreground">
            {isEn
              ? 'Phase 1 is private (one owner per workspace). Nicknames, household labels, private notes, and recognition status are optional — national IDs, family cards, and phone numbers are never required.'
              : 'Phase 1 bersifat privat (satu pemilik per ruang kerja). Nama panggilan, label keluarga, catatan pribadi, dan status perkenalan bersifat opsional — NIK, KK, nomor telepon, dan data identitas hukum tidak diwajibkan.'}
          </p>
        </section>

        <section className="rounded-[10px] border border-border bg-surface p-4">
          <h2 className="font-semibold text-foreground">
            {isEn ? '2. Private Notes & Recognition' : '2. Catatan & Perkenalan Privat'}
          </h2>
          <p className="mt-1 text-muted-foreground">
            {isEn
              ? 'Private notes and recognition status are always isolated to their author account (not even workspace owners can read another user’s notes or recognition). Search and metrics only count your own data.'
              : 'Catatan pribadi dan status perkenalan selalu terisolasi per akun pembuatnya (bahkan pemilik ruang kerja tidak dapat membaca catatan atau perkenalan akun lain). Pencarian dan ringkasan angka hanya menghitung data milik Anda sendiri.'}
          </p>
        </section>

        <section className="rounded-[10px] border border-border bg-surface p-4">
          <h2 className="font-semibold text-foreground">
            {isEn ? '3. Third-Party Map Tiles & GPS' : '3. Permintaan Peta Pihak Ketiga & GPS'}
          </h2>
          <p className="mt-1 text-muted-foreground">
            {isEn
              ? 'When opening the map, your browser requests map tiles from third-party providers (OpenFreeMap for street map and Esri ArcGIS World Imagery for satellite if enabled), so your IP and viewed viewport may be seen by those providers. Device GPS is only used in-browser to center the map and is never stored on the server.'
              : 'Saat membuka peta, browser Anda memuat tile peta dari penyedia pihak ketiga (OpenFreeMap untuk peta jalan dan Esri ArcGIS World Imagery untuk satelit bila diaktifkan), sehingga alamat IP dan area peta yang dilihat dapat diterima oleh penyedia tersebut. Lokasi GPS perangkat hanya dipakai di sisi browser untuk memusatkan peta dan tidak disimpan ke server. Target produksi menggunakan Protomaps PMTiles self-host untuk meminimalkan pengiriman area ke pihak ketiga.'}
          </p>
        </section>

        <section className="rounded-[10px] border border-border bg-surface p-4">
          <h2 className="font-semibold text-foreground">
            {isEn ? '4. House Photos & Offline Cache' : '4. Foto Rumah & Cache Offline'}
          </h2>
          <p className="mt-1 text-muted-foreground">
            {isEn ? (
              <>
                Photos are validated (JPEG/PNG/WebP, max 4 MB), re-encoded to strip EXIF/GPS
                metadata, and served over authenticated endpoints with{' '}
                <code className="font-mono">private, no-store</code>. The PWA service worker only
                caches static icons/manifest and never caches personal data, photos, or API
                responses offline.
              </>
            ) : (
              <>
                Foto rumah divalidasi (JPEG/PNG/WebP, maks. 4 MB), di-encode ulang untuk menghapus
                metadata EXIF/GPS, dan disajikan melalui endpoint terautentikasi dengan header{' '}
                <code className="font-mono">private, no-store</code>. Service worker PWA hanya
                menyimpan ikon/manifest statis dan tidak pernah menyimpan data pribadi, foto, atau
                respons API secara offline.
              </>
            )}
          </p>
        </section>

        <section className="rounded-[10px] border border-border bg-surface p-4">
          <h2 className="font-semibold text-foreground">
            {isEn ? '5. Retention & Deletion' : '5. Retensi & Penghapusan'}
          </h2>
          <p className="mt-1 text-muted-foreground">
            {isEn
              ? 'Private notes and photos can be permanently deleted at any time from the building detail panel. Account or workspace deletion requests follow a maximum 72-hour SLA under our operational retention policy.'
              : 'Catatan pribadi dan foto rumah dapat dihapus langsung kapan saja dari detail rumah (penghapusan permanen). Permintaan penghapusan akun/ruang kerja mengikuti SLA maksimal 72 jam pada kebijakan retensi operasional.'}
          </p>
        </section>

        <section className="rounded-[10px] border border-border bg-surface p-4">
          <h2 className="font-semibold text-foreground">
            {isEn ? '6. Optional Google Sign-In & Analytics' : '6. Masuk dengan Google & Analitik Opsional'}
          </h2>
          <p className="mt-1 text-muted-foreground">
            {isEn
              ? 'If you choose Sign in / Sign up with Google, PetaWarga requests only your verified email address and display name to create or link your account—never your Google contacts, Drive, or other private data. When Google Analytics 4 is enabled, PetaWarga strips query parameters and redacts private share tokens, incident tokens, and workspace IDs before recording aggregate page visits.'
              : 'Jika Anda memilih Daftar/Masuk dengan Google, PetaWarga hanya meminta alamat email terverifikasi dan nama tampilan untuk membuat atau menautkan akun—tidak pernah meminta kontak, Drive, atau data pribadi Google lainnya. Saat Google Analytics 4 diaktifkan, PetaWarga menghapus parameter query dan menyamarkan token tautan berbagi, token insiden, serta ID ruang kerja sebelum mencatat kunjungan halaman agregat.'}
          </p>
        </section>
      </div>
    </main>
  );
}
