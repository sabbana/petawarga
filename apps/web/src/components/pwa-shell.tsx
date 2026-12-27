'use client';

import { useEffect, useState } from 'react';
import { useI18n } from '@/lib/i18n';

export default function PwaShell() {
  const { locale } = useI18n();
  const [offline, setOffline] = useState(false);

  useEffect(() => {
    setOffline(!navigator.onLine);
    const onOffline = (): void => setOffline(true);
    const onOnline = (): void => setOffline(false);

    window.addEventListener('offline', onOffline);
    window.addEventListener('online', onOnline);

    if ('serviceWorker' in navigator && process.env.NODE_ENV === 'production') {
      navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => {
        // Non-blocking: app continues without SW registration.
      });
    }

    return () => {
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('online', onOnline);
    };
  }, []);

  if (!offline) return null;

  return (
    <div
      role="alert"
      aria-live="assertive"
      className="sticky top-0 z-50 border-b border-warning/40 bg-warning-surface px-4 py-2 text-center text-xs font-medium text-warning-text"
    >
      {locale === 'en'
        ? 'You are offline. Changes cannot be saved until you reconnect. Personal data is never cached offline.'
        : 'Anda sedang offline. Perubahan tidak dapat disimpan sampai koneksi kembali. Data pribadi tidak disimpan di cache offline.'}
    </div>
  );
}
