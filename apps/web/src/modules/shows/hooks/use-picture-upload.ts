'use client';
import { useEffect, useRef, useState } from 'react';
import type { Picture } from '@kataar/shared';
import { messageOf } from '@/common/services/api';
import { fileProblem } from '@/modules/shows/helpers/picture-file';
import { type Progress, sendPicture } from '@/modules/shows/services/pictures-api';

export type PictureUpload = ReturnType<typeof usePictureUpload>;

/** One picture on its way to us. It goes on while the form around it shows another step, and ends with the page. */
export function usePictureUpload(onReady: (picture: Picture) => void) {
  const [progress, setProgress] = useState<Progress | null>(null);
  const [error, setError] = useState<string | null>(null);
  const underway = useRef<AbortController>(null);
  useEffect(() => () => underway.current?.abort(), []);

  const stop = () => {
    underway.current?.abort();
    setProgress(null);
    setError(null);
  };
  const send = async (file: File) => {
    stop();
    const problem = fileProblem(file);
    if (problem) return setError(problem);
    const { signal } = (underway.current = new AbortController());
    // Whatever comes in after the next one was chosen is about the old one
    const unlessStopped = (tell: () => void) => signal.aborted || tell();
    try {
      const picture = await sendPicture(file, signal, (now) => unlessStopped(() => setProgress(now)));
      unlessStopped(() => {
        setProgress(null);
        onReady(picture);
      });
    } catch (caught) {
      unlessStopped(() => {
        setProgress(null);
        setError(messageOf(caught));
      });
    }
  };
  return { progress, error, send, stop };
}
