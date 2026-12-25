'use client';
import { useState, useSyncExternalStore } from 'react';
import { CopyButton } from '@/common/components/copy-button';
import { Share } from '@/common/components/icons';
import { TextButton } from '@/common/components/text-button';
import { toastFailed } from '@/common/helpers/toast';

const neverChanges = () => () => undefined;
/** A phone knows where its owner sends things. Whoever has a mouse wants the link, and pastes it where they like. */
const hasSheet = () => 'share' in navigator && matchMedia('(pointer: coarse)').matches;
const ownAddress = () => window.location.origin;

/** They looked at the sheet and closed it again. */
const thoughtBetter = (failure: unknown) =>
  failure instanceof DOMException && failure.name === 'AbortError';

/** `path` is the page of the event, and for a series that of the date that is shown. */
export const ShareEvent = ({ name, path }: { name: string; path: string }) => {
  const sheet = useSyncExternalStore(neverChanges, hasSheet, () => false);
  const url = useSyncExternalStore(neverChanges, ownAddress, () => '') + path;
  const [sheetFailed, setSheetFailed] = useState(false);

  if (!sheet || sheetFailed) {
    return (
      <CopyButton value={url} label={`Copy link: ${name}`}>
        Copy link
      </CopyButton>
    );
  }
  const share = async () => {
    try {
      await navigator.share({ title: name, url });
    } catch (failure) {
      if (thoughtBetter(failure)) {
        return;
      }
      setSheetFailed(true);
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
