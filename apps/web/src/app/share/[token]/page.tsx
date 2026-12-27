import type { Metadata } from 'next';
import PublicShareView from '@/components/public-share-view';

// Intentionally generic metadata so social scrapers never cache private/dynamic location details (D34).
export const metadata: Metadata = {
  title: 'PetaWarga — Lokasi Publik',
  description: 'Tautan lokasi non-hunian yang dibagikan melalui PetaWarga.',
  robots: { index: false, follow: false },
  openGraph: {
    title: 'PetaWarga — Lokasi Publik',
    description: 'Buka tautan untuk melihat detail lokasi publik.',
    type: 'website',
  },
};

export default async function SharePage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  return <PublicShareView token={token} />;
}
