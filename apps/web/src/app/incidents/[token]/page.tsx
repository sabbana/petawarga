import type { Metadata } from 'next';
import PublicIncidentMapView from '@/components/public-incident-map-view';
import {
  buildIncidentOgCopy,
  fetchPublicIncidentMapServer,
} from '@/lib/public-incident-og';

export const dynamic = 'force-dynamic';

/**
 * Dynamic OpenGraph metadata for WhatsApp/Telegram/X previews (D37).
 * Only reflects active verified public incident info; strictly preserves noindex/nofollow
 * and never exposes residential data, reporter identity, or internal IDs.
 */
export async function generateMetadata({
  params,
}: {
  params: Promise<{ token: string }>;
}): Promise<Metadata> {
  const { token } = await params;
  const data = await fetchPublicIncidentMapServer(token);
  const copy = buildIncidentOgCopy(data);

  return {
    title: copy.title,
    description: copy.description,
    robots: { index: false, follow: false },
    openGraph: {
      title: copy.title,
      description: copy.description,
      type: 'website',
      siteName: 'PetaWarga',
    },
    twitter: {
      card: 'summary_large_image',
      title: copy.title,
      description: copy.description,
    },
  };
}

export default async function PublicIncidentMapPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  return <PublicIncidentMapView token={token} />;
}
