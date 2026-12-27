import Link from 'next/link';

const STEPS = [
  {
    number: '1',
    title: 'Buat Ruang Kerja',
    body: 'Mulai dari ruang kerja pribadi khusus Anda — data tidak dibagikan ke siapa pun.',
  },
  {
    number: '2',
    title: 'Tandai Rumah di Peta',
    body: 'Pilih lokasi dari GPS atau peta satelit, lalu gambar poligon atau taruh penanda.',
  },
  {
    number: '3',
    title: 'Kenali & Catat Bertahap',
    body: 'Simpan nama panggilan, foto privat, dan catatan pribadi sesuai progres perkenalan Anda.',
  },
];

export default function HomePage() {
  return (
    <main className="mx-auto flex min-h-screen max-w-2xl flex-col justify-center px-5 py-10">
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
        <span className="inline-flex items-center rounded-full bg-green-50 px-3 py-1 text-xs font-medium text-green-800 ring-1 ring-inset ring-green-700/20">
          Peta Lingkungan Pribadi
        </span>
        <h1 className="mt-4 text-3xl font-semibold tracking-tight text-slate-900">PetaWarga</h1>
        <p className="mt-2 text-base leading-relaxed text-slate-600">
          Cara sederhana memetakan rumah di sekitar Anda dan mencatat warga yang sudah dikenal —
          langsung dari ponsel.
        </p>

        <ol className="mt-6 grid gap-3 sm:grid-cols-3" aria-label="Cara mulai menggunakan PetaWarga">
          {STEPS.map((step) => (
            <li
              key={step.number}
              className="rounded-xl border border-slate-100 bg-slate-50 p-3.5"
            >
              <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-green-700 text-xs font-semibold text-white">
                {step.number}
              </span>
              <h2 className="mt-2 text-sm font-semibold text-slate-900">{step.title}</h2>
              <p className="mt-1 text-xs leading-relaxed text-slate-600">{step.body}</p>
            </li>
          ))}
        </ol>

        <div className="mt-6 flex flex-wrap gap-3">
          <Link
            href="/login"
            className="inline-flex min-h-[44px] flex-1 items-center justify-center rounded-lg bg-green-700 px-5 text-sm font-medium text-white hover:bg-green-800 sm:flex-none"
          >
            Masuk
          </Link>
          <Link
            href="/register"
            className="inline-flex min-h-[44px] flex-1 items-center justify-center rounded-lg border border-slate-300 bg-white px-5 text-sm font-medium text-slate-800 hover:bg-slate-50 sm:flex-none"
          >
            Daftar Akun
          </Link>
          <Link
            href="/workspaces"
            className="inline-flex min-h-[44px] items-center justify-center rounded-lg px-4 text-sm font-medium text-slate-700 hover:bg-slate-100"
          >
            Ruang Kerja
          </Link>
        </div>

        <p className="mt-6 border-t border-slate-100 pt-4 text-xs text-slate-500">
          Catatan pribadi dan perkenalan selalu privat untuk akun Anda.{' '}
          <Link href="/privacy" className="font-medium text-green-700 underline">
            Baca Pemberitahuan Privasi
          </Link>
          .
        </p>
      </div>
    </main>
  );
}
