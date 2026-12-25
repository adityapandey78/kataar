'use client';
import { useEffect, useRef, useState } from 'react';
import { UPLOAD_STEP } from '@/common/constants/progress';
import { messageOf } from '@/common/services/api';
import type { Progress } from '@/common/services/send-file';

export interface FileUpload {
  progress: Progress | null;
  error: string | null;
  send(file: File): Promise<void>;
  stop(): void;
}

interface Way<Result> {
  /** What can be said against a file before it is sent. At once, if it can be. */
  problemOf(file: File): string | null | Promise<string | null>;
  send(file: File, signal: AbortSignal, onProgress: (progress: Progress) => void): Promise<Result>;
}

/** Files on their way to us, one for each `place` in a form. They go on while the form around them shows another step, and end with the page. */
export const useFileUploads = <Result>(
  { problemOf, send: sendIt }: Way<Result>,
  onReady: (place: string, result: Result) => void,
) => {
  const [states, setStates] = useState<Record<string, Pick<FileUpload, 'progress' | 'error'>>>({});
  const underway = useRef(new Map<string, AbortController>());
  useEffect(() => {
    const all = underway.current;
    return () => {
      for (const one of all.values()) {
        one.abort();
      }
    };
  }, []);

  const say = (place: string, progress: Progress | null, error: string | null = null) =>
    setStates((before) => ({ ...before, [place]: { progress, error } }));
  const stop = (place: string) => {
    underway.current.get(place)?.abort();
    say(place, null);
  };
  const send = async (place: string, file: File) => {
    stop(place);
    const controller = new AbortController();
    underway.current.set(place, controller);
    const { signal } = controller;
    // Whatever comes in after the next one was chosen is about the old one
    const unlessStopped = (tell: () => void) => signal.aborted || tell();
    const looking = problemOf(file);
    // While its length is read it is already on its way, or a form could be saved without it
    if (typeof looking !== 'string') {
      say(place, { step: UPLOAD_STEP.SENDING, share: 0 });
    }
    const problem = await looking;
    if (signal.aborted) {
      return;
    }
    if (problem) {
      return say(place, null, problem);
    }
    try {
      const result = await sendIt(file, signal, (now) => unlessStopped(() => say(place, now)));
      unlessStopped(() => {
        say(place, null);
        onReady(place, result);
      });
    } catch (caught) {
      unlessStopped(() => say(place, null, messageOf(caught)));
    }
  };
  const all = Object.values(states);
  return {
    of: (place: string): FileUpload => ({
      progress: null,
      error: null,
      ...states[place],
      send: (file) => send(place, file),
      stop: () => stop(place),
    }),
    onTheWay: all.some(({ progress }) => progress !== null),
    failed: all.some(({ error }) => error !== null),
  };
};

export const useFileUpload = <Result>(
  way: Way<Result>,
  onReady: (result: Result) => void,
): FileUpload => useFileUploads(way, (_place, result) => onReady(result)).of('');
