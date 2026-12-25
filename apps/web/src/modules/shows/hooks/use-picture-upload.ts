'use client';
import { useEffect, useRef, useState } from 'react';
import type { Picture } from '@kataar/shared';
import { messageOf } from '@/common/services/api';
import { fileProblem } from '@/modules/shows/helpers/picture-file';
import { type Progress, sendPicture } from '@/modules/shows/services/pictures-api';

export interface PictureUpload {
  progress: Progress | null;
  error: string | null;
  send(file: File): Promise<void>;
  stop(): void;
}
export type PictureUploads = ReturnType<typeof usePictureUploads>;

/** Pictures on their way to us, one for each `place` in a form. They go on while the form around them shows another step, and end with the page. */
export function usePictureUploads(onReady: (place: string, picture: Picture) => void) {
  const [states, setStates] = useState<Record<string, Pick<PictureUpload, 'progress' | 'error'>>>({});
  const underway = useRef(new Map<string, AbortController>());
  useEffect(() => {
    const all = underway.current;
    return () => {
      for (const one of all.values()) one.abort();
    };
  }, []);

  const say = (place: string, progress: Progress | null, error: string | null = null) => setStates((before) => ({ ...before, [place]: { progress, error } }));
  const stop = (place: string) => {
    underway.current.get(place)?.abort();
    say(place, null);
  };
  const send = async (place: string, file: File) => {
    stop(place);
    const problem = fileProblem(file);
    if (problem) return say(place, null, problem);
    const controller = new AbortController();
    underway.current.set(place, controller);
    const { signal } = controller;
    // Whatever comes in after the next one was chosen is about the old one
    const unlessStopped = (tell: () => void) => signal.aborted || tell();
    try {
      const picture = await sendPicture(file, signal, (now) => unlessStopped(() => say(place, now)));
      unlessStopped(() => {
        say(place, null);
        onReady(place, picture);
      });
    } catch (caught) {
      unlessStopped(() => say(place, null, messageOf(caught)));
    }
  };
  const all = Object.values(states);
  return {
    of: (place: string): PictureUpload => ({ progress: null, error: null, ...states[place], send: (file) => send(place, file), stop: () => stop(place) }),
    onTheWay: all.some(({ progress }) => progress !== null),
    failed: all.some(({ error }) => error !== null),
  };
}

export const usePictureUpload = (onReady: (picture: Picture) => void): PictureUpload => usePictureUploads((_place, picture) => onReady(picture)).of('');
