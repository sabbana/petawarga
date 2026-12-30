import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ToastProvider } from '../src/components/ui/toast';

describe('ToastProvider', () => {
  it('renders children and an accessible notification region at bottom-right', () => {
    const html = renderToStaticMarkup(
      createElement(ToastProvider, null, createElement('div', null, 'Isi halaman')),
    );
    expect(html).toContain('Isi halaman');
    expect(html).toContain('aria-label="Notifikasi aplikasi"');
    expect(html).toContain('right-4');
    expect(html).toContain('--pw-bottom-nav-height');
    expect(html).toContain('min-[621px]:bottom-4');
  });
});
