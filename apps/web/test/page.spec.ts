import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import HomePage from '../src/app/page';

describe('web root page smoke', () => {
  it('renders accessible PetaWarga heading', () => {
    const html = renderToStaticMarkup(HomePage());
    expect(html).toContain('<h1');
    expect(html).toContain('PetaWarga');
    expect(html).toContain('<main');
  });
});
