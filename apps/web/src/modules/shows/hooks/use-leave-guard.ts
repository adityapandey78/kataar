'use client';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';

/** Marks the entries of the browser's history that belong to the guarded page. */
interface Entry {
  /** One before the first: whoever arrives here is on the way out. */
  floor?: boolean;
  inside?: boolean;
}
/** Pages whose work was saved. They stay in the history, and Back must not open them empty again. */
const finished = new Set<string>();
const entry = () => (window.history.state ?? {}) as Entry;

/**
 * Asks before leaving a page with something typed and not saved, by a link, by Back, or by closing the tab.
 * Back cannot be stopped once pressed, so a second entry of the same page lies under the first and catches it.
 */
export const useLeaveGuard = (unsaved: boolean) => {
  const router = useRouter();
  const [leaving, setLeaving] = useState<{ go(): void; stay?(): void } | null>(null);
  const released = useRef(false);

  useEffect(() => {
    if (entry().inside) {
      return;
    }
    if (entry().floor && finished.has(window.location.pathname)) {
      return window.history.back();
    }
    finished.delete(window.location.pathname);
    window.history.replaceState({ floor: true }, '');
    window.history.pushState({ inside: true }, '');
  }, []);

  useEffect(() => {
    const here = window.location.pathname;
    const onPop = () => {
      if (window.location.pathname !== here || !entry().floor) {
        return;
      }
      if (!unsaved || released.current) {
        return window.history.back();
      }
      setLeaving({ go: () => window.history.back(), stay: () => window.history.forward() });
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, [unsaved]);

  useEffect(() => {
    if (!unsaved) {
      return;
    }
    const here = window.location.pathname;
    // No site can put its own question here
    const onUnload = (event: BeforeUnloadEvent) => {
      if (!released.current) {
        event.preventDefault();
      }
    };
    const onClick = (event: MouseEvent) => {
      if (
        released.current ||
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey
      ) {
        return;
      }
      const link =
        event.target instanceof Element ? event.target.closest<HTMLAnchorElement>('a[href]') : null;
      if (
        !link ||
        link.target === '_blank' ||
        link.origin !== window.location.origin ||
        link.pathname === here
      ) {
        return;
      }
      event.preventDefault();
      event.stopPropagation();
      setLeaving({ go: () => router.push(link.pathname + link.search) });
    };
    window.addEventListener('beforeunload', onUnload);
    window.addEventListener('click', onClick, true);
    return () => {
      window.removeEventListener('beforeunload', onUnload);
      window.removeEventListener('click', onClick, true);
    };
  }, [unsaved, router]);

  return {
    asking: leaving !== null,
    stay: () => {
      leaving?.stay?.();
      setLeaving(null);
    },
    leave: () => {
      released.current = true;
      setLeaving(null);
      leaving?.go();
    },
    /** Saved: nothing is lost any more by going on. */
    release: () => {
      released.current = true;
      finished.add(window.location.pathname);
    },
  };
};
