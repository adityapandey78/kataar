'use client';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { keepOneLight } from '@/common/helpers/one-light';
import { INK_STRIP } from '@/common/helpers/poster-seed';
import { beginWait, endWait } from '@/common/helpers/wait-clock';
import { useAfter } from '@/common/hooks/use-after';

/** Sooner than this nobody noticed that they waited. */
const NOTICEABLE_MS = 300;
/** Something went wrong on the way, or the way led back here. */
const GIVE_UP_MS = 20_000;

/**
 * Answers a press on a link until the next page is there. On a slow connection that page's own skeleton is still on its way too.
 * Listens to the whole page, so that no link has to know about it.
 */
export const Going = () => {
  const here = usePathname();
  const [pressed, setPressed] = useState<HTMLAnchorElement | null>(null);
  const [seen, setSeen] = useState(here);
  if (seen !== here) {
    setSeen(here);
    setPressed(null);
  }

  useEffect(keepOneLight, []);
  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      // Whoever goes there without loading a new document has prevented that. Otherwise the browser shows it itself
      if (!event.defaultPrevented) {
        return;
      }
      const link =
        event.target instanceof Element ? event.target.closest<HTMLAnchorElement>('a[href]') : null;
      // A filter, or a jump within the page, answers by itself
      if (
        link &&
        link.origin === window.location.origin &&
        link.pathname !== window.location.pathname
      ) {
        setPressed(link);
      }
    };
    window.addEventListener('click', onClick);
    return () => window.removeEventListener('click', onClick);
  }, []);

  useEffect(() => {
    if (!pressed) {
      return;
    }
    pressed.toggleAttribute('data-going', true);
    beginWait();
    const timer = setTimeout(() => setPressed(null), GIVE_UP_MS);
    return () => {
      pressed.toggleAttribute('data-going', false);
      endWait();
      clearTimeout(timer);
    };
  }, [pressed]);

  return <output>{pressed && <Sign />}</output>;
};

/** The inks for the next sheet, on the edge of the window where a printing press has them. */
const Sign = () =>
  useAfter(NOTICEABLE_MS) && (
    <span className="going">
      {INK_STRIP.map((ink, place) => (
        <i key={ink} style={{ background: ink, animationDelay: `${place * 160}ms` }} />
      ))}
      <span className="sr-only">Opening the page</span>
    </span>
  );
