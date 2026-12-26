'use client';
import { useEffect, useRef } from 'react';
import { isFocusLost } from '@/common/helpers/focus';
import { describeMoment } from '@/modules/event/components/waiting-moments';
import { WaitingStage } from '@/modules/event/components/waiting-stage';
import { ROOM_STEP } from '@/modules/event/constants/waiting-room';
import type { WaitingRoomProps } from '@/modules/event/types/components';

const RECONNECTING =
  'The waiting room does not answer at the moment. This page keeps trying by itself. If you have joined, your place is kept.';

export const WaitingRoom = (props: WaitingRoomProps) => {
  const { event, room, error } = props;
  const heading = useRef<HTMLHeadingElement>(null);
  const isOutside = room.step.name === ROOM_STEP.OUTSIDE || room.step.name === ROOM_STEP.OVER;
  const canJoin = isOutside && !error?.hasReachedPersonLimit;
  const couldJoin = useRef(canJoin);
  useEffect(() => {
    // The button went away with the press, and the keyboard with it. At any other step it stays where it is.
    if (couldJoin.current && !canJoin && isFocusLost()) {
      heading.current?.focus({ preventScroll: true });
    }
    couldJoin.current = canJoin;
  }, [canJoin]);
  const moment = describeMoment(props);
  return (
    <WaitingStage
      ref={heading}
      seed={event.id}
      error={error}
      {...moment}
      explanation={room.isReconnecting ? RECONNECTING : moment.explanation}
    />
  );
};
