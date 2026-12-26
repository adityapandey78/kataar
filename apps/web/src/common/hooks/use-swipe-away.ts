'use client';
import { type PointerEvent, useRef } from 'react';
import type { Swipe } from '@/common/types/hooks';

/** In pixels. Less is a press. */
const MIN_DRAG = 8;
const MIN_SWIPE = 64;
/** Pixels in a millisecond. */
const MIN_FLICK_SPEED = 0.11;

/** Which way is out: -1 at the top of the screen, 1 at the bottom. */
const nearestEdge = (card: HTMLElement) =>
  Math.sign(card.getBoundingClientRect().top - innerHeight / 2);

const isThrownAway = (card: HTMLElement, swipe: Swipe, endedAt: number): boolean => {
  const distance = Math.abs(swipe.offsetX || swipe.offsetY);
  const isOutwards = swipe.offsetX !== 0 || swipe.offsetY * nearestEdge(card) > 0;
  const isFarEnough = distance > MIN_SWIPE;
  const isFastEnough = distance / (endedAt - swipe.startedAt) > MIN_FLICK_SPEED;
  return isOutwards && (isFarEnough || isFastEnough);
};

export const useSwipeAway = (onSwipeAway: (transform: string) => void) => {
  const swipeRef = useRef<Swipe | null>(null);

  const startSwipe = (event: PointerEvent<HTMLElement>) => {
    if (swipeRef.current || event.button !== 0) {
      return;
    }
    swipeRef.current = {
      startX: event.clientX,
      startY: event.clientY,
      startedAt: event.timeStamp,
      offsetX: 0,
      offsetY: 0,
      isMoving: false,
    };
    // The clock stands still under a finger, so a press on Undo in the last moment counts
    event.currentTarget.dataset.held = '';
  };

  const moveCard = (event: PointerEvent<HTMLElement>) => {
    const swipe = swipeRef.current;
    if (!swipe || !event.isPrimary) {
      return;
    }
    const card = event.currentTarget;
    const deltaX = event.clientX - swipe.startX;
    const deltaY = event.clientY - swipe.startY;
    if (!swipe.isMoving && Math.hypot(deltaX, deltaY) < MIN_DRAG) {
      return;
    }
    // Not before, or the buttons on it could never be pressed
    if (!swipe.isMoving) {
      card.setPointerCapture(event.pointerId);
    }
    swipe.isMoving = true;
    if (Math.abs(deltaX) > Math.abs(deltaY)) {
      swipe.offsetX = deltaX;
      swipe.offsetY = 0;
    } else {
      const isOutwards = deltaY * nearestEdge(card) > 0;
      swipe.offsetX = 0;
      // Away from its edge it gives only a little
      swipe.offsetY = isOutwards ? deltaY : deltaY / 6;
    }
    card.style.transform = `translate(${swipe.offsetX}px, ${swipe.offsetY}px)`;
  };

  const endSwipe = (event: PointerEvent<HTMLElement>) => {
    if (!event.isPrimary) {
      return;
    }
    const swipe = swipeRef.current;
    swipeRef.current = null;
    const card = event.currentTarget;
    delete card.dataset.held;
    if (!swipe?.isMoving) {
      return;
    }
    if (event.type === 'pointerup' && isThrownAway(card, swipe, event.timeStamp)) {
      onSwipeAway(
        `translate(${Math.sign(swipe.offsetX) * 120}%, ${Math.sign(swipe.offsetY) * 180}%)`,
      );
    } else {
      card.style.transform = '';
    }
  };

  return {
    onPointerDown: startSwipe,
    onPointerMove: moveCard,
    onPointerUp: endSwipe,
    onPointerCancel: endSwipe,
    // Pressed near its edge and let go outside, the end would never be heard
    onPointerLeave: endSwipe,
  };
};
