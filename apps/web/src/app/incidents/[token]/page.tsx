import type { Metadata } from 'next';
import PublicIncidentMapView from '@/components/public-incident-map-view';

// Strictly generic metadata so search engines & social scrapers never cache private/dynamic incident info (D36).
export const metadata: Metadata = {
  title: 'PetaWarga — Peta Kejadian & Kondisi Lingkungan',
  description: 'Informasi kejadian dan kondisi darurat terverifikasi dari warga setempat.',
  robots: { index: false, follow: false },
  openGraph: {
    title: 'PetaWarga — Peta Kejadian & Kondisi Lingkungan',
    description: 'Buka tautan untuk melihat peta kejadian aktif yang dibagikan.',
    type: 'website',
  },
};

export default async function PublicIncidentMapPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  return <PublicIncidentMapView token={token} />;
}
