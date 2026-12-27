import type { AreaBoundary } from '@petawarga/contracts';
import { describe, expect, it } from 'vitest';
import { FakeDiscoveryProvider } from '../src/modules/discovery/fake-discovery.provider';

describe('FakeDiscoveryProvider', () => {
  it('returns deterministic paginated synthetic footprints', async () => {
    const provider = new FakeDiscoveryProvider();
    const boundary: AreaBoundary = {
      type: 'Polygon',
      coordinates: [
        [
          [110.0, -7.0],
          [110.004, -7.0],
          [110.004, -7.004],
          [110.0, -7.004],
          [110.0, -7.0],
        ],
      ],
    };

    const page1 = await provider.discover(boundary);
    expect(page1.items).toHaveLength(2);
    expect(page1.nextCursor).toBe('page-2');

    const page2 = await provider.discover(boundary, page1.nextCursor);
    expect(page2.items).toHaveLength(1);
    expect(page2.nextCursor).toBeUndefined();
  });
});
