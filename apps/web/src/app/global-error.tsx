'use client';

import { RefreshCw, ShieldCheck } from 'lucide-react';

/**
 * Root fallback when layout.tsx itself fails (must render its own <html> & <body>).
 */
export default function GlobalErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="id">
      <body
        style={{
          margin: 0,
          minHeight: '100vh',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          background: '#F7F9F8',
          color: '#172E26',
          fontFamily: 'system-ui, -apple-system, sans-serif',
          padding: '24px',
        }}
      >
        <div
          style={{
            width: '100%',
            maxWidth: '520px',
            background: '#FFFFFF',
            border: '1px solid #DFE7E2',
            borderRadius: '20px',
            padding: '28px',
          }}
        >
          <p style={{ margin: 0, fontSize: '13px', fontWeight: 600, color: '#176448' }}>
            Error 500 · Gangguan server
          </p>
          <h1 style={{ margin: '12px 0 0', fontSize: '28px', lineHeight: 1.15 }}>
            Maaf, ada gangguan.
          </h1>
          <p style={{ margin: '12px 0 24px', fontSize: '14px', lineHeight: 1.6, color: '#52665E' }}>
            Terjadi kesalahan pada sistem kami. Coba muat ulang halaman beberapa saat lagi.
          </p>
          <button
            type="button"
            onClick={() => reset()}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '8px',
              minHeight: '44px',
              padding: '0 20px',
              borderRadius: '10px',
              border: 'none',
              background: '#176448',
              color: '#FFFFFF',
              fontSize: '14px',
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            <RefreshCw size={16} aria-hidden="true" />
            Coba lagi
          </button>
          <p
            style={{
              margin: '24px 0 0',
              paddingTop: '14px',
              borderTop: '1px solid #DFE7E2',
              display: 'flex',
              justifyContent: 'space-between',
              fontSize: '12px',
              color: '#52665E',
            }}
          >
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
              <ShieldCheck size={14} aria-hidden="true" />
              PetaWarga
            </span>
            <span>HTTP 500{error.digest ? ` · ${error.digest}` : ''}</span>
          </p>
        </div>
      </body>
    </html>
  );
}
