import type { Metadata, Viewport } from 'next';
import { Geist, Geist_Mono } from 'next/font/google';
import type { ReactNode } from 'react';
import { PreferencesProvider } from '@/components/preferences-provider';
import GoogleAnalytics from '@/components/google-analytics';
import PwaShell from '@/components/pwa-shell';
import { ToastProvider } from '@/components/ui/toast';
import { I18nProvider } from '@/lib/i18n';
import './globals.css';

const geist = Geist({
  subsets: ['latin'],
  display: 'swap',
  variable: '--font-geist',
});

const geistMono = Geist_Mono({
  subsets: ['latin'],
  display: 'swap',
  variable: '--font-geist-mono',
});

function resolveMetadataBase(): URL {
  const raw =
    process.env.NEXT_PUBLIC_APP_URL ??
    (process.env.VERCEL_PROJECT_PRODUCTION_URL
      ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
      : undefined) ??
    (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : undefined) ??
    'http://localhost:4000';
  try {
    return new URL(raw);
  } catch {
    return new URL('http://localhost:4000');
  }
}

export const metadata: Metadata = {
  metadataBase: resolveMetadataBase(),
  title: 'PetaWarga',
  description:
    'Peta lingkungan privat & info kejadian darurat warga — petakan rumah dan fasilitas, kenali tetangga, dan bagikan peta banjir atau akses terputus dengan privasi terjaga.',
  manifest: '/manifest.webmanifest',
};

export const viewport: Viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#176448' },
    { media: '(prefers-color-scheme: dark)', color: '#151C19' },
  ],
  width: 'device-width',
  initialScale: 1,
};

// Reads only non-sensitive UI preferences (palette, light/dark mode, locale) before first paint to prevent flash.
const PREFERENCES_INIT_SCRIPT = `(function(){try{var d=document.documentElement;var p=localStorage.getItem('pw_color_theme');if(p==='ocean'||p==='midnight'||p==='clay'||p==='olive')d.setAttribute('data-palette',p);var m=localStorage.getItem('pw_color_mode');if(m==='light'||m==='dark')d.setAttribute('data-theme',m);var l=localStorage.getItem('pw_locale');if(l==='en'||l==='id')d.lang=l;}catch(e){}})();`;

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html
      lang="id"
      className={`${geist.variable} ${geistMono.variable}`}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: PREFERENCES_INIT_SCRIPT }} />
      </head>
      <body className="min-h-screen bg-background font-sans text-foreground antialiased">
        <GoogleAnalytics measurementId={process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID} />
        <PreferencesProvider>
          <I18nProvider>
            <ToastProvider>
              <PwaShell />
              {children}
            </ToastProvider>
          </I18nProvider>
        </PreferencesProvider>
      </body>
    </html>
  );
}
