import { describe, expect, it } from 'vitest';
import { ApiError, NetworkError } from '@/common/services/api';
import { saveOutcomeNotice, waitingRoomOffNotice } from '@/modules/shows/helpers/notices';

const OPENS = 'Fri 2 Jan, 12 noon';
const notOnSale = (error: unknown) => saveOutcomeNotice({ kind: 'not_on_sale', error }, null);

describe('what saving an event led to', () => {
  it('sends a draft on to its sale', () => {
    expect(saveOutcomeNotice({ kind: 'draft' }, OPENS)).toMatchObject({
      title: 'Saved as a draft',
      text: expect.stringContaining('put it on sale from here'),
    });
    expect(saveOutcomeNotice({ kind: 'changed' }, OPENS)).toMatchObject({
      title: 'Your changes are saved',
      text: expect.stringContaining('still a draft'),
    });
  });

  it('says whether buyers can buy yet, and offers the link', () => {
    expect(saveOutcomeNotice({ kind: 'on_sale' }, null)).toMatchObject({
      title: 'It is on sale',
      action: 'Copy link',
    });
    expect(saveOutcomeNotice({ kind: 'on_sale' }, OPENS)).toMatchObject({
      title: 'Buyers can see it now',
      text: `Sales open by themselves on ${OPENS}. Send the link before then.`,
      action: 'Copy link',
    });
  });

  it('leads to what kept it from going on sale', () => {
    expect(
      notOnSale(new ApiError(422, 'event.starts_in_past', 'An event must start in the future')),
    ).toMatchObject({ tone: 'failed', title: 'Saved, but not on sale', action: 'Change the date' });
    const changed = notOnSale(new ApiError(409, 'event.changed', 'Someone changed this event.'));
    expect(changed.text).toMatch(/^Somebody else changed this event meanwhile/);
    expect(changed.action).toBeUndefined();
  });

  it('gives any other reason as a whole sentence', () => {
    for (const reason of [
      'Sales must open before the event starts',
      'Sales must open before the event starts.',
    ]) {
      expect(notOnSale(new ApiError(422, 'event.sales_open_after_start', reason))).toMatchObject({
        text: 'Sales must open before the event starts. Buyers cannot see the event yet. Everything you typed is saved.',
        action: 'Check the event',
      });
    }
  });

  it('claims no reason when no answer came', () => {
    for (const error of [new NetworkError(true), new ApiError(500, null, 'Something went wrong')]) {
      expect(notOnSale(error).text).toMatch(/^No answer came from Kataar/);
    }
  });
});

describe('switching the waiting room off', () => {
  it.each([
    [1, '1 person has joined already'],
    [1_240, '1,240 people have joined already'],
    [null, 'People may have joined already'],
  ])('warns when %s joined', (joined, title) => {
    expect(waitingRoomOffNotice(joined)).toMatchObject({
      tone: 'careful',
      title,
      text: expect.stringMatching(/^They lose their place/),
    });
  });

  it('is no loss while nobody has joined', () => {
    expect(waitingRoomOffNotice(0)).toEqual({
      text: 'Nobody has joined yet, so nobody loses a place.',
    });
  });
});
