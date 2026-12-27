import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'PetaWarga — Peta Lingkungan Pribadi',
    short_name: 'PetaWarga',
    description: 'Peta lingkungan pribadi berbasis mobile untuk mencatat rumah, keluarga, dan perkenalan.',
    start_url: '/workspaces',
    display: 'standalone',
    background_color: '#f8fafc',
    theme_color: '#15803d',
    lang: 'id',
    icons: [
      {
        src: '/icons/icon-192.svg',
        sizes: '192x192',
        type: 'image/svg+xml',
        purpose: 'any',
      },
      {
        src: '/icons/icon-512.svg',
        sizes: '512x512',
        type: 'image/svg+xml',
        purpose: 'any',
      },
    ],
  };
}
