'use client';
import { useState, useSyncExternalStore } from 'react';
import { CopyButton } from '@/common/components/copy-button';
import { Share } from '@/common/components/icons';
import { TextButton } from '@/common/components/text-button';
import { logFailure } from '@/common/helpers/log-failure';
import { neverChanges } from '@/common/helpers/never-changes';
import { toastFailed } from '@/common/helpers/toast';

/** A phone knows where its owner sends things. Whoever has a mouse wants the link, and pastes it where they like. */
const hasShareSheet = () => 'share' in navigator && matchMedia('(pointer: coarse)').matches;

const isDismissed = (failure: unknown) =>
  failure instanceof DOMException && failure.name === 'AbortError';

/** `path` is the page of the event, and for a series that of the date that is shown. */
export const ShareEvent = ({ name, path }: { name: string; path: string }) => {
  const canShare = useSyncExternalStore(neverChanges, hasShareSheet, () => false);
  const getAddress = () => window.location.origin + path;
  const [hasFailed, setHasFailed] = useState(false);

  if (!canShare || hasFailed) {
    return (
      <CopyButton value={getAddress} label={`Copy link: ${name}`}>
        Copy link
      </CopyButton>
    );
  }
  const share = async () => {
    try {
      await navigator.share({ title: name, url: getAddress() });
    } catch (failure) {
      if (isDismissed(failure)) {
        return;
      }
      logFailure(failure);
      setHasFailed(true);
      toastFailed('Not shared. You can copy the link instead');
    }
  };
  return (
    <TextButton onClick={() => void share()}>
      <Share />
      Share
      <span className="sr-only"> {name}</span>
    </TextButton>
  );
};
