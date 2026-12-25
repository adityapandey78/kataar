'use client';
import type { PointerEvent, ReactNode } from 'react';
import { MOUSE } from '@/common/constants/keyboard';

const DEGREES = 7;

const lean = (event: PointerEvent<HTMLDivElement>) => {
  if (event.pointerType !== MOUSE) {
    return;
  }
  const box = event.currentTarget.getBoundingClientRect();
  const x = (event.clientX - box.left) / box.width - 0.5;
  const y = (event.clientY - box.top) / box.height - 0.5;
  event.currentTarget.style.transform = `perspective(900px) rotateX(${-y * DEGREES}deg) rotateY(${x * DEGREES}deg)`;
};

/** Leans toward a mouse, like a card held between two fingers. Touch is left alone so it never fights scrolling. */
export const Tilt = ({ children, className = '' }: { children: ReactNode; className?: string }) => {
  return (
    <div
      className={`tilt ${className}`}
      onPointerMove={lean}
      onPointerLeave={(event) => {
        event.currentTarget.style.transform = '';
      }}
    >
      {children}
    </div>
  );
};
