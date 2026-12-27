'use client';

import { useEffect, useState } from 'react';

export default function PwaShell() {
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
      className="sticky top-0 z-50 border-b border-amber-300 bg-amber-100 px-4 py-2 text-center text-xs font-medium text-amber-950"
    >
      Anda sedang offline. Perubahan tidak dapat disimpan sampai koneksi kembali. Data pribadi tidak
      disimpan di cache offline.
    </div>
  );
}
