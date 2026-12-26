'use client';
import { usePathname, useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { syncBlankShimmer } from '@/common/helpers/blank-shimmer';
import { INK_STRIP } from '@/common/helpers/poster-seed';
import { startWait, endWait } from '@/common/helpers/wait-clock';
import { useHasElapsed } from '@/common/hooks/use-has-elapsed';

/** Sooner than this nobody noticed that they waited. */
const SHOW_AFTER_MS = 300;
/** Something went wrong on the way, or the way led back here. */
const GIVE_UP_MS = 20_000;

const findPageLink = (event: MouseEvent): HTMLAnchorElement | null => {
  // Whoever goes there without loading a new document has prevented that. Otherwise the browser shows it itself
  if (!event.defaultPrevented || !(event.target instanceof Element)) {
    return null;
  }
  const link = event.target.closest<HTMLAnchorElement>('a[href]');
  const { origin, pathname, search } = window.location;
  // A jump within the page answers by itself, and so does a filter, which stops its press before it gets here
  const opensAnotherPage =
    link?.origin === origin && link.pathname + link.search !== pathname + search;
  return opensAnotherPage ? link : null;
};

/** Listens to the whole page, so that no link has to know about it. */
export const NavigationIndicator = () => {
  const address = `${usePathname()}?${useSearchParams()}`;
  const [pressedLink, setPressedLink] = useState<HTMLAnchorElement | null>(null);
  const [lastAddress, setLastAddress] = useState(address);
  if (lastAddress !== address) {
    setLastAddress(address);
    setPressedLink(null);
  }

  useEffect(syncBlankShimmer, []);
  useEffect(() => {
    const rememberLink = (event: MouseEvent) => {
      const link = findPageLink(event);
      if (link) {
        setPressedLink(link);
      }
    };
    window.addEventListener('click', rememberLink);
    return () => window.removeEventListener('click', rememberLink);
  }, []);

  useEffect(() => {
    if (!pressedLink) {
      return;
    }
    pressedLink.toggleAttribute('data-going', true);
    startWait();
    const timer = setTimeout(() => setPressedLink(null), GIVE_UP_MS);
    return () => {
      pressedLink.toggleAttribute('data-going', false);
      endWait();
      clearTimeout(timer);
    };
  }, [pressedLink]);

  return <output>{pressedLink && <InkStrip />}</output>;
};

const InkStrip = () => {
  const isNoticeable = useHasElapsed(SHOW_AFTER_MS);
  if (!isNoticeable) {
    return null;
  }
  return (
    <span className="going">
      {INK_STRIP.map((ink, place) => (
        <i key={ink} style={{ background: ink, animationDelay: `${place * 160}ms` }} />
      ))}
      <span className="sr-only">Opening the page</span>
    </span>
  );
};
