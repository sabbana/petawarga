'use client';

import { usePathname } from 'next/navigation';
import Script from 'next/script';
import { useEffect } from 'react';
import { isValidGaMeasurementId, sanitizeAnalyticsPath } from '@/lib/analytics';

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
  }
}

interface GoogleAnalyticsProps {
  measurementId?: string;
}

/**
 * Privacy-first Google Analytics 4 loader (D38).
 * Disables automatic URL capture and emits sanitized page_view events without query strings,
 * private share tokens, incident tokens, or workspace IDs.
 */
export default function GoogleAnalytics({ measurementId }: GoogleAnalyticsProps) {
  const pathname = usePathname();
  const validId = isValidGaMeasurementId(measurementId) ? measurementId.trim() : null;

  useEffect(() => {
    if (!validId || typeof window === 'undefined') return;
    const sanitizedPath = sanitizeAnalyticsPath(pathname);
    const sanitizedLocation = `${window.location.origin}${sanitizedPath}`;

    window.dataLayer = window.dataLayer ?? [];
    if (typeof window.gtag !== 'function') {
      window.gtag = function gtag(...args: unknown[]) {
        window.dataLayer?.push(args);
      };
    }

    window.gtag('event', 'page_view', {
      page_path: sanitizedPath,
      page_location: sanitizedLocation,
    });
  }, [pathname, validId]);

  if (!validId) {
    return null;
  }

  return (
    <>
      <Script
        src={`https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(validId)}`}
        strategy="afterInteractive"
      />
      <Script id="petawarga-ga4-init" strategy="afterInteractive">
        {`
          window.dataLayer = window.dataLayer || [];
          function gtag(){dataLayer.push(arguments);}
          window.gtag = gtag;
          gtag('js', new Date());
          gtag('config', ${JSON.stringify(validId)}, {
            send_page_view: false,
            anonymize_ip: true
          });
        `}
      </Script>
    </>
  );
}
