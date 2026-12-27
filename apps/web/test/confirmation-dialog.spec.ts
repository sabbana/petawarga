import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ConfirmationDialog } from '../src/components/ui/confirmation-dialog';

describe('ConfirmationDialog', () => {
  it('returns null safely on SSR before portal mount', () => {
    const closedHtml = renderToStaticMarkup(
      createElement(ConfirmationDialog, {
        open: false,
        tone: 'warning',
        title: 'Arsipkan bangunan?',
        description: 'Bangunan ini akan disembunyikan.',
        confirmLabel: 'Arsipkan bangunan',
        onCancel: () => undefined,
        onConfirm: () => undefined,
      }),
    );
    expect(closedHtml).toBe('');

    const openSsrHtml = renderToStaticMarkup(
      createElement(ConfirmationDialog, {
        open: true,
        tone: 'danger',
        title: 'Hapus catatan pribadi?',
        description: 'Catatan akan dihapus permanen.',
        confirmLabel: 'Hapus catatan',
        onCancel: () => undefined,
        onConfirm: () => undefined,
      }),
    );
    expect(openSsrHtml).toBe('');
  });
});
