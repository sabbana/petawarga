'use client';

import { ArrowLeft, Globe, Lock, ShieldCheck } from 'lucide-react';
import Link from 'next/link';
import PublicHeader from '@/components/marketing/public-header';
import { useI18n } from '@/lib/i18n';

interface PolicySection {
  id: string;
  titleId: string;
  titleEn: string;
  bodyId: string;
  bodyEn: string;
}

const POLICY_SECTIONS: PolicySection[] = [
  {
    id: 'scope',
    titleId: '1. Data yang Diproses & Minimisasi Data',
    titleEn: '1. Data Processed & Data Minimization',
    bodyId:
      'PetaWarga hanya memproses data yang diperlukan untuk membuat akun dan mengelola peta lingkungan Anda, yaitu alamat email, nama tampilan, serta catatan peta yang Anda masukkan secara sukarela. Nama panggilan, label keluarga, dan catatan rumah bersifat opsional—NIK, Kartu Keluarga, dan nomor telepon tidak pernah diwajibkan.',
    bodyEn:
      'PetaWarga processes only the data required to run your account and neighborhood map: email address, display name, and map entries you choose to record. Nicknames, household labels, and notes are optional—national IDs, family cards, and phone numbers are never required.',
  },
  {
    id: 'private-layer',
    titleId: '2. Isolasi Catatan Pribadi, Perkenalan & Mode Ruang Kerja',
    titleEn: '2. Private Notes, Recognition & Workspace Isolation',
    bodyId:
      'Catatan pribadi dan status perkenalan selalu terisolasi untuk akun pembuatnya sendiri—bahkan pemilik atau admin ruang kerja tidak dapat membaca catatan maupun status perkenalan milik akun lain. Ruang kerja bersifat Pribadi secara bawaan; pada mode Berbagi atau Komunitas tertutup, data hunian tetap tertutup secara bawaan (default-deny) dan hanya tampil sesuai kebijakan izin yang disetujui.',
    bodyEn:
      'Personal notes and recognition status are strictly isolated to their author—not even workspace owners or admins can view another member’s notes or recognition progress. Workspaces default to Private; in Shared or closed Community modes, residential fields stay default-deny and appear only when explicitly permitted.',
  },
  {
    id: 'public-sharing',
    titleId: '3. Tautan Publik Opsional (Insiden Darurat & Titik Non-Hunian)',
    titleEn: '3. Opt-in Public Links (Incident Alerts & Non-Residential Points)',
    bodyId:
      'Pemilik ruang kerja dapat membuat tautan baca-saja untuk peta insiden terverifikasi (seperti banjir, longsor, pohon tumbang, atau jalan terputus) maupun titik fasilitas umum/non-hunian. Setiap tautan memakai token acak yang disimpan di server dalam bentuk hash SHA-256, memiliki masa aktif terbatas, dapat dicabut kapan saja, bersifat anonim (tanpa data hunian maupun identitas pelapor), dan menggunakan header no-store serta noindex, nofollow.',
    bodyEn:
      'Workspace owners may generate read-only links for verified incident maps (such as floods, landslides, fallen trees, or blocked roads) or non-residential points of interest. Every link uses a random token stored server-side as a SHA-256 hash, expires automatically, can be revoked immediately, stays strictly anonymous (zero home or reporter identity data), and serves no-store plus noindex, nofollow headers.',
  },
  {
    id: 'photos-offline',
    titleId: '4. Foto, Penghapusan Metadata EXIF/GPS & Cache Aplikasi',
    titleEn: '4. Photos, EXIF/GPS Stripping & App Cache',
    bodyId:
      'Setiap foto yang diunggah (JPEG, PNG, atau WebP, maks. 4 MB) divalidasi dan di-encode ulang ke format WebP untuk menghapus metadata EXIF dan koordinat GPS secara otomatis. Foto privat disajikan melalui endpoint terautentikasi dengan header private, no-store, sedangkan foto bukti insiden hanya tampil di tautan publik bila disetujui secara eksplisit oleh pengurus. Service worker PWA hanya menyimpan aset statis antarmuka dan tidak menyimpan data pribadi, foto, atau respons API secara offline.',
    bodyEn:
      'Uploaded photos (JPEG, PNG, or WebP, up to 4 MB) are validated and re-encoded to WebP to strip EXIF and GPS metadata automatically. Private photos are served via authenticated endpoints with private, no-store headers, and incident evidence photos appear on public links only when explicitly opted in by admins. The PWA service worker caches only static UI assets and never caches personal records, photos, or API responses offline.',
  },
  {
    id: 'maps-gps',
    titleId: '5. Penyedia Peta Pihak Ketiga & Lokasi Perangkat (GPS)',
    titleEn: '5. Third-Party Map Providers & Device GPS',
    bodyId:
      'Saat Anda membuka peta, browser memuat tile peta dari penyedia pihak ketiga (OpenFreeMap untuk peta jalan dan Esri ArcGIS untuk citra satelit/pratinjau peta) sehingga alamat IP dan area viewport peta dapat diterima oleh penyedia tersebut. Akses lokasi GPS perangkat hanya digunakan langsung di browser untuk memusatkan tampilan peta dan tidak dikirim atau disimpan ke server PetaWarga.',
    bodyEn:
      'When you view a map, your browser loads map tiles from third-party providers (OpenFreeMap for street maps and Esri ArcGIS for satellite/map previews), which may receive your IP address and viewed map viewport. Device GPS is used solely inside your browser to center the map and is never transmitted to or stored on PetaWarga servers.',
  },
  {
    id: 'sso-analytics',
    titleId: '6. Masuk dengan Google & Analitik Kunjungan Terbatas',
    titleEn: '6. Google Sign-In & Privacy-Sanitized Analytics',
    bodyId:
      'Jika Anda memilih mendaftar atau masuk dengan Google, PetaWarga hanya meminta alamat email terverifikasi dan nama tampilan untuk membuat atau menautkan akun—tidak pernah meminta akses ke kontak, Google Drive, atau layanan pribadi Google lainnya. Untuk memahami penggunaan halaman secara agregat, PetaWarga menggunakan Google Analytics 4 dengan penghapusan parameter query serta penyamaran otomatis pada token tautan berbagi, token insiden, dan ID ruang kerja sebelum data dikirim.',
    bodyEn:
      'When you sign up or sign in with Google, PetaWarga requests only your verified email address and display name to create or link your account—never your Google contacts, Drive, or other private services. To measure aggregate page usage, PetaWarga uses Google Analytics 4 with query strings stripped and share tokens, incident tokens, and workspace IDs redacted before any page view is recorded.',
  },
  {
    id: 'retention',
    titleId: '7. Kendali Data, Retensi & Penghapusan',
    titleEn: '7. Data Control, Retention & Deletion',
    bodyId:
      'Anda dapat mengubah atau menghapus catatan pribadi, foto, bangunan, laporan insiden, serta mencabut tautan berbagi kapan saja langsung dari dalam aplikasi. Laporan insiden yang selesai atau melewati masa tayang otomatis keluar dari tautan publik. Permintaan penghapusan akun atau ruang kerja diproses permanen dalam batas waktu maksimal 72 jam.',
    bodyEn:
      'You can edit or permanently delete personal notes, photos, buildings, incident reports, and revoke public share links at any time directly in the app. Resolved or expired incident reports leave public links automatically. Full account or workspace deletion requests are processed permanently within a maximum 72-hour window.',
  },
];

export default function PrivacyPage() {
  const { locale, t } = useI18n();
  const isEn = locale === 'en';

  return (
    <div className="min-h-screen bg-background text-foreground">
      <PublicHeader rightHref="/login" rightLabel={t('loginBtn')} showArrow sticky />

      <main className="mx-auto max-w-4xl px-4 py-8 sm:px-6 sm:py-12">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-[14px] font-semibold text-accent hover:underline"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>{isEn ? 'Back to Home' : 'Kembali ke Beranda'}</span>
          </Link>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface px-3 py-1 text-[12px] font-medium text-muted-foreground">
            <ShieldCheck className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
            {isEn ? 'Last updated: December 2026' : 'Diperbarui: Desember 2026'}
          </span>
        </div>

        <header className="mt-5 rounded-[22px] border border-border bg-surface p-6 shadow-xs sm:p-8">
          <p className="inline-flex items-center gap-2 rounded-full border border-border bg-background px-3 py-1 text-[12px] font-semibold text-muted-foreground">
            <span className="h-2 w-2 rounded-full bg-accent" aria-hidden="true" />
            {isEn ? 'Privacy & Data Protection' : 'Privasi & Perlindungan Data'}
          </p>
          <h1 className="mt-3 text-[28px] leading-[1.15] font-bold tracking-[-0.025em] text-foreground sm:text-[36px]">
            {isEn ? 'Privacy Notice' : 'Pemberitahuan Privasi'}
          </h1>
          <p className="mt-3 max-w-2xl text-[15.5px] leading-[1.68] text-muted-foreground sm:text-[16.5px]">
            {isEn
              ? 'PetaWarga is designed with a strict boundary between private residential mapping and optional public emergency alerts. Below is a clear summary of how your data is stored, protected, and controlled.'
              : 'PetaWarga dirancang dengan batas tegas antara pemetaan hunian warga yang privat dan berbagi info insiden publik yang bersifat opsional. Berikut ringkasan jelas cara data Anda disimpan, dilindungi, dan dikendalikan.'}
          </p>

          <div className="mt-6 grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            <div className="rounded-[16px] border border-border bg-accent-surface/65 p-4">
              <div className="flex items-center gap-2 text-[14px] font-bold text-foreground">
                <Lock className="h-4 w-4 shrink-0 text-accent" aria-hidden="true" />
                <span>{isEn ? 'Private Layer (Homes & Notes)' : 'Layer Privat (Hunian & Catatan)'}</span>
              </div>
              <p className="mt-1.5 text-[14px] leading-[1.6] text-muted-foreground">
                {isEn
                  ? 'Homes, household labels, recognition progress, and personal notes stay private to your workspace and author account.'
                  : 'Data rumah, keluarga, status perkenalan, dan catatan pribadi tetap privat untuk ruang kerja dan akun pembuatnya.'}
              </p>
            </div>

            <div className="rounded-[16px] border border-border bg-background p-4">
              <div className="flex items-center gap-2 text-[14px] font-bold text-foreground">
                <Globe className="h-4 w-4 shrink-0 text-accent" aria-hidden="true" />
                <span>
                  {isEn ? 'Public Layer (Opt-in Alerts)' : 'Layer Publik (Insiden atas Izin)'}
                </span>
              </div>
              <p className="mt-1.5 text-[14px] leading-[1.6] text-muted-foreground">
                {isEn
                  ? 'Expiring, revocable, anonymous snapshots for verified emergencies—zero residential addresses or reporter identities exposed.'
                  : 'Tautan berbatas waktu, dapat dicabut, dan anonim untuk info insiden terverifikasi—tanpa alamat rumah atau identitas pelapor.'}
              </p>
            </div>
          </div>
        </header>

        <div className="mt-6 space-y-4">
          {POLICY_SECTIONS.map((section) => (
            <section
              key={section.id}
              className="rounded-[18px] border border-border bg-surface p-5 shadow-xs sm:p-6"
            >
              <h2 className="text-[17px] leading-[1.3] font-bold tracking-[-0.015em] text-foreground sm:text-[18px]">
                {isEn ? section.titleEn : section.titleId}
              </h2>
              <p className="mt-2.5 text-[15px] leading-[1.7] text-muted-foreground">
                {isEn ? section.bodyEn : section.bodyId}
              </p>
            </section>
          ))}
        </div>

        <footer className="mt-8 flex flex-wrap items-center justify-between gap-4 rounded-[18px] border border-border bg-surface px-5 py-4 text-[14px] text-muted-foreground">
          <span>
            {isEn
              ? 'Ready to manage your neighborhood map?'
              : 'Siap mengelola peta lingkungan Anda?'}
          </span>
          <div className="flex items-center gap-4 font-semibold">
            <Link href="/workspaces" className="text-accent hover:underline">
              {t('workspacesBtn')}
            </Link>
            <Link href="/register" className="text-foreground hover:text-accent hover:underline">
              {isEn ? 'Create account' : 'Daftar sekarang'}
            </Link>
          </div>
        </footer>
      </main>
    </div>
  );
}
