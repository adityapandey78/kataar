import { afterEach, describe, expect, it, vi } from 'vitest';
import { changeOpening, publishShow, putMapBack } from '@/modules/shows/services/shows-api';

/** Refuses the change, and shows the event as `status` to whoever looks. */
const refusing = (code: string, status = 'on_sale') =>
  vi.stubGlobal('fetch', vi.fn<typeof fetch>(async (_, init) => (init?.method === 'GET' ? Response.json({ status }) : Response.json({ code, message: 'No.' }, { status: 409 }))));
const at = { salesOpenAt: '2030-01-02T06:30:00.000Z', waitingRoom: false };

afterEach(() => vi.unstubAllGlobals());

describe('asking again after an answer that was lost', () => {
  it('is not refused for what the first try has done', async () => {
    refusing('event.not_draft');
    await expect(publishShow('e1')).resolves.toBeUndefined();
    refusing('event.sales_opened');
    await expect(changeOpening('e1', { ...at, salesOpenAt: null })).resolves.toBeUndefined();
  });

  it('is refused when somebody has closed sales since, or buyers would be sent to a closed door', async () => {
    refusing('event.not_draft', 'closed');
    await expect(publishShow('e1')).rejects.toMatchObject({ code: 'event.not_draft' });
    refusing('event.sales_opened', 'closed');
    await expect(changeOpening('e1', { ...at, salesOpenAt: null })).rejects.toMatchObject({ code: 'event.sales_opened' });
  });

  it('is refused for everything else', async () => {
    refusing('event.changed');
    await expect(publishShow('e1', 'v1')).rejects.toMatchObject({ code: 'event.changed' });
    refusing('event.sales_opened');
    await expect(changeOpening('e1', at)).rejects.toMatchObject({ code: 'event.sales_opened' });
  });
});

describe('putting a map back', () => {
  const map = { sections: [] };
  const venueWith = (placement: object | null) => {
    const asked = vi.fn<typeof fetch>(async () => Response.json({ id: 'v1', stage: null, sections: [{ id: 's1', placement }] }));
    vi.stubGlobal('fetch', asked);
    return () => asked.mock.calls.map(([, init]) => init?.method);
  };

  it('saves it while there is none', async () => {
    const asked = venueWith(null);
    await putMapBack('v1', map);
    expect(asked()).toEqual(['GET', 'PUT']);
  });

  it('leaves the one that somebody has drawn meanwhile', async () => {
    const asked = venueWith({ x: 0, y: 0, rotation: 0 });
    await expect(putMapBack('v1', map)).rejects.toMatchObject({ code: 'map.drawn_meanwhile' });
    expect(asked()).toEqual(['GET']);
  });
});
