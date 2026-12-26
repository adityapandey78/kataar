import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { saveEventName } from '@/common/helpers/event-name-storage';
import { prefersReducedMotion } from '@/common/helpers/motion';
import { useInterval } from '@/common/hooks/use-interval';
import { FIRST_SHOW, useShow } from '@/modules/landing/components/show';
import type { PrintedPoster } from '@/modules/landing/types/components';

const EXAMPLE_NAMES = [
  FIRST_SHOW,
  'Basement Techno',
  'Kathak by Candlelight',
  'Garba on the Pier',
  'Open Mic Sunday',
];
const NEXT_EXAMPLE_MS = 3_600;
/** The art waits for a pause in typing, or the whole page would change colour with every letter. */
const TYPING_PAUSE_MS = 420;
const MAX_POSTERS = 4;

export const useShowName = (isVisible: boolean) => {
  const { seed, setName, setSeed } = useShow();
  // Null until the visitor goes to the field
  const [typedName, setTypedName] = useState<string | null>(null);
  const [posters, setPosters] = useState<PrintedPoster[]>([{ key: 0, seed }]);
  const exampleIndexRef = useRef(0);

  const printPoster = (nextSeed: string) => {
    if (nextSeed === seed) {
      return;
    }
    setSeed(nextSeed);
    setPosters((printed) =>
      [...printed, { key: printed.at(-1)!.key + 1, seed: nextSeed }].slice(-MAX_POSTERS),
    );
  };

  useInterval(NEXT_EXAMPLE_MS, isVisible && typedName === null, () => {
    if (prefersReducedMotion()) {
      return;
    }
    exampleIndexRef.current = (exampleIndexRef.current + 1) % EXAMPLE_NAMES.length;
    const exampleName = EXAMPLE_NAMES[exampleIndexRef.current]!;
    setName(exampleName);
    printPoster(exampleName);
  });

  const printTypedPoster = useEffectEvent(printPoster);
  useEffect(() => {
    const trimmedName = typedName?.trim();
    if (!trimmedName) {
      return;
    }
    const timer = setTimeout(() => printTypedPoster(trimmedName), TYPING_PAUSE_MS);
    return () => clearTimeout(timer);
  }, [typedName]);

  const stopExamples = () => setTypedName((typed) => typed ?? '');
  const typeName = (text: string) => {
    setTypedName(text);
    setName(text.trim() || seed);
    saveEventName(text.trim());
  };

  return { typedName: typedName ?? '', posters, stopExamples, typeName };
};
