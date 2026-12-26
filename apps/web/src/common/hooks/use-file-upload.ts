'use client';
import { useEffect, useRef, useState } from 'react';
import { UPLOAD_STEP } from '@/common/constants/progress';
import { logFailure } from '@/common/helpers/log-failure';
import { messageOf } from '@/common/services/api';
import type { FileUpload, FileUploader } from '@/common/types/hooks';
import type { Progress } from '@/common/types/services';

/** They go on while the form around them shows another step, and end with the page. */
export const useFileUploads = <Result>(
  { findProblem, send: sendFile }: FileUploader<Result>,
  onReady: (place: string, result: Result) => void,
) => {
  const [states, setStates] = useState<Record<string, Pick<FileUpload, 'progress' | 'error'>>>({});
  const controllersRef = useRef(new Map<string, AbortController>());
  useEffect(() => {
    const controllers = controllersRef.current;
    return () => {
      for (const controller of controllers.values()) {
        controller.abort();
      }
    };
  }, []);

  const update = (place: string, progress: Progress | null, error: string | null = null) =>
    setStates((before) => ({ ...before, [place]: { progress, error } }));
  const stop = (place: string) => {
    controllersRef.current.get(place)?.abort();
    update(place, null);
  };
  const send = async (place: string, file: File) => {
    stop(place);
    const controller = new AbortController();
    controllersRef.current.set(place, controller);
    const { signal } = controller;
    // Whatever comes in after the next one was chosen is about the old one
    const unlessStopped = (action: () => void) => signal.aborted || action();
    const finding = findProblem(file);
    // While its length is read it is already on its way, or a form could be saved without it
    if (typeof finding !== 'string') {
      update(place, { step: UPLOAD_STEP.SENDING, share: 0 });
    }
    const problem = await finding;
    if (signal.aborted) {
      return;
    }
    if (problem) {
      return update(place, null, problem);
    }
    try {
      const result = await sendFile(file, signal, (progress) =>
        unlessStopped(() => update(place, progress)),
      );
      unlessStopped(() => {
        update(place, null);
        onReady(place, result);
      });
    } catch (caught) {
      unlessStopped(() => {
        logFailure(caught);
        update(place, null, messageOf(caught));
      });
    }
  };
  const uploads = Object.values(states);
  return {
    of: (place: string): FileUpload => ({
      progress: null,
      error: null,
      ...states[place],
      send: (file) => send(place, file),
      stop: () => stop(place),
    }),
    onTheWay: uploads.some(({ progress }) => progress !== null),
    failed: uploads.some(({ error }) => error !== null),
  };
};

export const useFileUpload = <Result>(
  uploader: FileUploader<Result>,
  onReady: (result: Result) => void,
): FileUpload => useFileUploads(uploader, (_place, result) => onReady(result)).of('');
