import Link from 'next/link';

export default function PrivacyPage() {
  return (
    <main className="mx-auto max-w-2xl px-4 py-8">
      <Link href="/workspaces" className="text-sm font-medium text-green-700 hover:underline">
        ← Kembali
      </Link>
      <h1 className="mt-2 text-2xl font-semibold tracking-tight text-slate-900">
        Pemberitahuan Privasi (Phase 1 — Personal POC)
      </h1>
      <p className="mt-2 text-sm text-slate-600">
        Versi internal POC (2026-12-27). Review hukum formal UU PDP (UU No. 27/2022) dan OSM ODbL
        wajib diselesaikan sebelum Phase 2 atau akses multi-pengguna/publik.
      </p>

      <div className="mt-6 space-y-4 text-sm leading-relaxed text-slate-800">
        <section className="rounded-xl border border-slate-200 bg-white p-4">
          <h2 className="font-semibold text-slate-900">1. Data yang Diproses & Ruang Lingkup</h2>
          <p className="mt-1">
            Phase 1 bersifat privat (satu pemilik per ruang kerja). Nama panggilan, label keluarga,
            catatan pribadi, dan status perkenalan bersifat opsional — NIK, KK, nomor telepon, dan
            data identitas hukum tidak diwajibkan.
          </p>
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-4">
          <h2 className="font-semibold text-slate-900">2. Catatan & Perkenalan Privat</h2>
          <p className="mt-1">
            Catatan pribadi dan status perkenalan selalu terisolasi per akun pembuatnya (bahkan
            pemilik ruang kerja tidak dapat membaca catatan atau perkenalan akun lain). Pencarian
            dan ringkasan angka hanya menghitung data milik Anda sendiri.
          </p>
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-4">
          <h2 className="font-semibold text-slate-900">3. Permintaan Peta Pihak Ketiga & GPS</h2>
          <p className="mt-1">
            Saat membuka peta, browser Anda memuat tile peta dari penyedia pihak ketiga (OpenFreeMap
            untuk peta jalan dan Esri ArcGIS World Imagery untuk satelit bila diaktifkan), sehingga
            alamat IP dan area peta yang dilihat dapat diterima oleh penyedia tersebut. Lokasi GPS
            perangkat hanya dipakai di sisi browser untuk memusatkan peta dan{' '}
            <strong>tidak disimpan</strong> ke server. Target produksi menggunakan Protomaps
            PMTiles self-host untuk meminimalkan pengiriman area ke pihak ketiga.
          </p>
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-4">
          <h2 className="font-semibold text-slate-900">4. Foto Rumah & Cache Offline</h2>
          <p className="mt-1">
            Foto rumah divalidasi (JPEG/PNG/WebP, maks. 5 MB), di-encode ulang untuk menghapus
            metadata EXIF/GPS, dan disajikan melalui endpoint terautentikasi dengan header{' '}
            <code>private, no-store</code>. Service worker PWA hanya menyimpan ikon/manifest statis
            dan tidak pernah menyimpan data pribadi, foto, atau respons API secara offline.
          </p>
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-4">
          <h2 className="font-semibold text-slate-900">5. Retensi & Penghapusan</h2>
          <p className="mt-1">
            Catatan pribadi dan foto rumah dapat dihapus langsung kapan saja dari detail rumah
            (penghapusan permanen). Permintaan penghapusan akun/ruang kerja mengikuti SLA maksimal
            72 jam pada kebijakan retensi operasional.
          </p>
        </section>
      </div>
    </main>
  );
}
