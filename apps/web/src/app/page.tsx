export default function HomePage() {
  return (
    <main className="mx-auto flex min-h-screen max-w-2xl flex-col justify-center px-6 py-12">
      <div className="rounded-xl border border-slate-200 bg-white p-8 shadow-sm">
        <span className="inline-flex items-center rounded-full bg-green-50 px-3 py-1 text-xs font-medium text-green-800 ring-1 ring-inset ring-green-700/20">
          Foundation · PW-01
        </span>
        <h1 className="mt-4 text-3xl font-semibold tracking-tight text-slate-900">PetaWarga</h1>
        <p className="mt-3 text-base leading-relaxed text-slate-600">
          Ruang kerja privat untuk memetakan rumah dan mengenali lingkungan secara bertahap.
        </p>
        <p className="mt-2 text-sm text-slate-500">
          Fondasi monorepo aktif. Fitur domain akan ditambahkan setelah review PW-01.
        </p>
      </div>
    </main>
  );
}
