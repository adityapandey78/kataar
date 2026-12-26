import { describe, expect, it } from 'vitest';
import type { EventDetails } from '@/common/types/event';
import { eventScreenState } from '@/modules/event/helpers/event-screen-state';
import type { EventScreenProps, RoomStep } from '@/modules/event/types/event';

const WAITING: RoomStep = { name: 'line', number: 9, ahead: 8, minutes: null };
const INSIDE: RoomStep = { name: 'inside', until: '2026-08-01T10:10:00Z' };

const stateOf = (
  event: Partial<EventDetails>,
  other: {
    hasEnded?: boolean;
    left?: number | null;
    leftInStalls?: number;
    opensAt?: string;
    step?: RoomStep;
  } = {},
) =>
  eventScreenState(
    {
      event: {
        status: 'on_sale',
        sections: [{ id: 'stalls' }, { id: 'floor' }],
        ...event,
      } as EventDetails,
      opensAt: other.opensAt ?? null,
      room: other.step ? ({ step: other.step } as EventScreenProps['room']) : null,
      hasEnded: other.hasEnded ?? false,
      availability: {
        stalls: { left: other.leftInStalls ?? 0, isLoading: false },
        floor: { left: other.left === undefined ? 5 : other.left, isLoading: false },
      },
      activeHold: null,
      error: null,
    },
    false,
  );

describe('what the page of an event is about', () => {
  it('is that it was cancelled, before that it is over, stopped or closed', () => {
    const closed = { status: 'closed', stopped: true, cancelled: true } as const;
    expect(stateOf(closed, { hasEnded: true }).pageState).toBe('cancelled');
    expect(stateOf({ ...closed, cancelled: false }, { hasEnded: true }).pageState).toBe('ended');
    expect(stateOf({ ...closed, cancelled: false }).pageState).toBe('stopped');
    expect(stateOf({ status: 'closed' }).pageState).toBe('closed');
  });

  it('is sold out only while no countdown says when more comes', () => {
    expect(stateOf({}, { left: 0 })).toMatchObject({ pageState: 'sold_out', canChoose: false });
    expect(stateOf({}, { left: 0, opensAt: '2026-08-01T10:00:00Z' }).pageState).toBe('on_sale');
    expect(stateOf({})).toMatchObject({ pageState: 'on_sale', canChoose: true });
  });

  it('is on sale as long as one section has places, or nobody knows how many', () => {
    expect(stateOf({}, { left: 5 })).toMatchObject({ isSoldOut: false, canChoose: true });
    expect(stateOf({}, { left: null })).toMatchObject({ isSoldOut: false, canChoose: true });
    expect(stateOf({}, { left: 0, leftInStalls: 1 })).toMatchObject({ canChoose: true });
  });

  it('lets nobody choose before their turn in the waiting room', () => {
    expect(stateOf({}, { step: WAITING }).canChoose).toBe(false);
    expect(stateOf({}, { step: INSIDE }).canChoose).toBe(true);
  });
});
