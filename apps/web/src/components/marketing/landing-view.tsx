'use client';

import { ArrowRight, HeartHandshake, Map, MapPinned, ShieldCheck, Users } from 'lucide-react';
import Link from 'next/link';
import { useRef, useState } from 'react';
import PublicHeader from './public-header';
import VillageSceneCard, { type SceneMode } from './village-scene-card';

const FEATURES = [
  {
    icon: MapPinned,
    title: 'Petakan rumah',
    body: 'Temukan bangunan dan tandai rumah di lingkungan RT-mu.',
  },
  {
    icon: Users,
    title: 'Kenali keluarga',
    body: 'Ingat nama tetangga dan anggota keluarga secara bertahap.',
  },
  {
    icon: HeartHandshake,
    title: 'Tumbuhkan kerukunan',
    body: 'Bangun hubungan yang lebih akrab, dengan privasi tetap terjaga.',
  },
];

export default function LandingView() {
  const [sceneMode, setSceneMode] = useState<SceneMode>('village');
  const sceneRef = useRef<HTMLDivElement | null>(null);

  function handleExplorePlan(): void {
    setSceneMode('plan');
    sceneRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  return (
    <div className="min-h-screen bg-background px-0 py-0 sm:px-4 sm:py-6">
      <div className="mx-auto max-w-6xl overflow-hidden bg-surface sm:rounded-[24px] sm:border sm:border-border sm:shadow-sm">
        <PublicHeader rightHref="/login" rightLabel="Masuk" showArrow />

        <main>
          <section className="grid items-center gap-8 px-5 py-8 sm:px-8 sm:py-12 lg:grid-cols-[minmax(0,0.92fr)_minmax(0,1.08fr)] lg:gap-12">
            <div>
              <p className="inline-flex items-center gap-2.5 text-[13px] font-medium text-muted-foreground">
                <span className="inline-block h-[1.5px] w-7 bg-border" aria-hidden="true" />
                Kenali lingkunganmu
              </p>
              <h1 className="mt-4 text-[34px] leading-[1.08] font-bold tracking-[-0.03em] text-foreground sm:text-[46px]">
                Kenal tetangga,
                <br />
                <span className="text-accent">dekatkan warga.</span>
              </h1>
              <p className="mt-5 max-w-md text-[15px] leading-[1.65] text-muted-foreground">
                Mulai dari satu rumah. Petakan lingkungan, kenali keluarga tetangga, dan bangun
                kedekatan di tempat tinggalmu.
              </p>

              <div className="mt-7 flex flex-wrap gap-3">
                <Link
                  href="/register"
                  className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-[12px] bg-primary px-6 text-[14px] font-semibold text-primary-foreground shadow-sm transition-opacity hover:opacity-90"
                >
                  <span>Mulai memetakan</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
                <button
                  type="button"
                  onClick={handleExplorePlan}
                  className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-[12px] border border-border bg-surface px-5 text-[14px] font-semibold text-foreground transition-colors hover:bg-accent-surface"
                >
                  <Map className="h-4 w-4 text-accent" aria-hidden="true" />
                  <span>Jelajahi denah</span>
                </button>
              </div>

              <p className="mt-6 flex items-center gap-2 text-[13px] text-muted-foreground">
                <ShieldCheck className="h-4 w-4 shrink-0 text-accent" aria-hidden="true" />
                <span>
                  Peta pribadi, data hanya untukmu.{' '}
                  <Link href="/privacy" className="font-medium text-accent hover:underline">
                    Privasi
                  </Link>
                </span>
              </p>
            </div>

            <div ref={sceneRef} className="min-w-0">
              <VillageSceneCard mode={sceneMode} onModeChange={setSceneMode} />
            </div>
          </section>

          <section
            id="cara-kerja"
            aria-label="Cara kerja PetaWarga"
            className="grid gap-6 border-t border-border bg-surface px-5 py-7 sm:grid-cols-3 sm:px-8"
          >
            {FEATURES.map((feature) => {
              const Icon = feature.icon;
              return (
                <div key={feature.title} className="flex items-start gap-3.5">
                  <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-[12px] bg-accent-surface text-accent">
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <h2 className="text-[14px] font-semibold text-foreground">{feature.title}</h2>
                    <p className="mt-1 text-[13px] leading-relaxed text-muted-foreground">
                      {feature.body}
                    </p>
                  </div>
                </div>
              );
            })}
          </section>
        </main>
      </div>
    </div>
  );
}
