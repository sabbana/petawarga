import Link from 'next/link';

export default function HomePage() {
  return (
    <main className="mx-auto flex min-h-screen max-w-2xl flex-col justify-center px-6 py-12">
      <div className="rounded-xl border border-slate-200 bg-white p-8 shadow-sm">
        <span className="inline-flex items-center rounded-full bg-green-50 px-3 py-1 text-xs font-medium text-green-800 ring-1 ring-inset ring-green-700/20">
          Phase 1 · Private Workspace
        </span>
        <h1 className="mt-4 text-3xl font-semibold tracking-tight text-slate-900">PetaWarga</h1>
        <p className="mt-3 text-base leading-relaxed text-slate-600">
          Ruang kerja privat untuk memetakan rumah dan mengenali lingkungan secara bertahap.
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <Link
            href="/login"
            className="inline-flex min-h-[44px] items-center justify-center rounded-lg bg-green-700 px-5 text-sm font-medium text-white hover:bg-green-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-green-700"
          >
            Masuk
          </Link>
          <Link
            href="/register"
            className="inline-flex min-h-[44px] items-center justify-center rounded-lg border border-slate-300 bg-white px-5 text-sm font-medium text-slate-800 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-600"
          >
            Daftar Akun
          </Link>
          <Link
            href="/workspaces"
            className="inline-flex min-h-[44px] items-center justify-center rounded-lg px-4 text-sm font-medium text-slate-700 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-600"
          >
            Ruang Kerja
          </Link>
        </div>
      </div>
    </main>
  );
}
