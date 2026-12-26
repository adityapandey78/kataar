'use client';
import { useEffect, useState } from 'react';
import { type Json, positionOf, type RoomView } from '@kataar/shared';

/** The draw is the same for everyone, and each browser works out its own position from it. Null until that is done. */
export const useDrawnPosition = (
  placeNumber: number | undefined,
  draw: Json<RoomView>['draw'] | undefined,
): number | null => {
  const [result, setResult] = useState<{ drawKey: string; position: number } | null>(null);
  const drawKey =
    placeNumber !== undefined && draw ? `${placeNumber}:${draw.size}:${draw.seed}` : null;
  useEffect(() => {
    if (!drawKey) {
      return;
    }
    let isCurrent = true;
    const [number, size, seed] = drawKey.split(':') as [string, string, string];
    void positionOf(Number(number), { seed, size: Number(size) }).then(
      (position) => isCurrent && setResult({ drawKey, position }),
    );
    return () => {
      isCurrent = false;
    };
  }, [drawKey]);
  return result?.drawKey === drawKey ? (result?.position ?? null) : null;
};
