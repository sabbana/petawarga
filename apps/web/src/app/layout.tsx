import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import PwaShell from '@/components/pwa-shell';
import './globals.css';

export const metadata: Metadata = {
  title: 'PetaWarga',
  description: 'Peta lingkungan pribadi berbasis mobile.',
  manifest: '/manifest.webmanifest',
};

export const viewport: Viewport = {
  themeColor: '#15803d',
  width: 'device-width',
  initialScale: 1,
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="id">
      <body className="min-h-screen bg-slate-50 text-slate-900 antialiased">
        <PwaShell />
        {children}
      </body>
    </html>
  );
}
