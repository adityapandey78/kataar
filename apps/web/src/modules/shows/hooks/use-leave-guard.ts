'use client';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { opensElsewhere } from '@/common/helpers/opens-elsewhere';
import type { HistoryEntry } from '@/modules/shows/types/hooks';

/** Pages whose work was saved. They stay in the history, and Back must not open them empty again. */
const finishedPaths = new Set<string>();
const currentEntry = () => (window.history.state ?? {}) as HistoryEntry;

/** Back cannot be stopped once pressed, so a second entry of the same page lies under the first and catches it. */
export const useLeaveGuard = (hasUnsavedChanges: boolean) => {
  const router = useRouter();
  const [stoppedExit, setStoppedExit] = useState<{ leave(): void; stay?(): void } | null>(null);
  const isReleased = useRef(false);

  useEffect(() => {
    if (currentEntry().inside) {
      return;
    }
    if (currentEntry().floor && finishedPaths.has(window.location.pathname)) {
      return window.history.back();
    }
    finishedPaths.delete(window.location.pathname);
    window.history.replaceState({ floor: true }, '');
    window.history.pushState({ inside: true }, '');
  }, []);

  useEffect(() => {
    const guardedPath = window.location.pathname;
    const askOnBack = () => {
      if (window.location.pathname !== guardedPath || !currentEntry().floor) {
        return;
      }
      if (!hasUnsavedChanges || isReleased.current) {
        return window.history.back();
      }
      setStoppedExit({
        leave: () => window.history.back(),
        stay: () => window.history.forward(),
      });
    };
    window.addEventListener('popstate', askOnBack);
    return () => window.removeEventListener('popstate', askOnBack);
  }, [hasUnsavedChanges]);

  useEffect(() => {
    if (!hasUnsavedChanges) {
      return;
    }
    const guardedPath = window.location.pathname;
    // No site can put its own question here
    const askOnClosingTab = (event: BeforeUnloadEvent) => {
      if (!isReleased.current) {
        event.preventDefault();
      }
    };
    const askOnLink = (event: MouseEvent) => {
      const link = isReleased.current ? null : findLinkAway(event, guardedPath);
      if (!link) {
        return;
      }
      event.preventDefault();
      event.stopPropagation();
      setStoppedExit({ leave: () => router.push(link.pathname + link.search) });
    };
    window.addEventListener('beforeunload', askOnClosingTab);
    window.addEventListener('click', askOnLink, true);
    return () => {
      window.removeEventListener('beforeunload', askOnClosingTab);
      window.removeEventListener('click', askOnLink, true);
    };
  }, [hasUnsavedChanges, router]);

  return {
    isAsking: stoppedExit !== null,
    stay: () => {
      stoppedExit?.stay?.();
      setStoppedExit(null);
    },
    leave: () => {
      isReleased.current = true;
      setStoppedExit(null);
      stoppedExit?.leave();
    },
    release: () => {
      isReleased.current = true;
      finishedPaths.add(window.location.pathname);
    },
  };
};

const findLinkAway = (event: MouseEvent, guardedPath: string): HTMLAnchorElement | null => {
  if (event.button !== 0 || opensElsewhere(event) || !(event.target instanceof Element)) {
    return null;
  }
  const link = event.target.closest<HTMLAnchorElement>('a[href]');
  const isLinkAway =
    link &&
    link.target !== '_blank' &&
    link.origin === window.location.origin &&
    link.pathname !== guardedPath;
  return isLinkAway ? link : null;
};
