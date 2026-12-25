'use client';
import Link from 'next/link';
import { type CSSProperties, useEffect, useRef, useState } from 'react';
import { Poster } from '@/common/components/poster';
import { KEYBOARD_KEY } from '@/common/constants/keyboard';
import { ROUTE } from '@/common/constants/routes';
import { keepEventName } from '@/common/helpers/named-event';
import { useEvery } from '@/common/hooks/use-every';
import { FIRST_SHOW, useShow } from '@/modules/landing/components/show';
import { OpenStore, organizationOf, useVisitor } from '@/modules/landing/components/visitor';
import { useVisible } from '@/modules/landing/hooks/use-visible';

const EXAMPLES = [
  FIRST_SHOW,
  'Basement Techno',
  'Kathak by Candlelight',
  'Garba on the Pier',
  'Open Mic Sunday',
];
const EXAMPLE_MS = 3_600;
/** The art waits for a pause in typing, or the whole page would change colour with every letter. */
const SETTLE_MS = 420;
const STACK = 4;

export const Opening = () => {
  const { name, seed, setName, setSeed } = useShow();
  const visitor = useVisitor();
  const organization = organizationOf(visitor);
  const [typed, setTyped] = useState<string | null>(null);
  const [stack, setStack] = useState([{ key: 0, seed }]);
  const [section, visible] = useVisible<HTMLElement>();
  const example = useRef(0);

  const print = (next: string) => {
    if (next === seed) {
      return;
    }
    setSeed(next);
    setStack((posters) => [...posters, { key: posters.at(-1)!.key + 1, seed: next }].slice(-STACK));
  };

  useEvery(EXAMPLE_MS, visible && typed === null, () => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      return;
    }
    example.current = (example.current + 1) % EXAMPLES.length;
    const next = EXAMPLES[example.current]!;
    setName(next);
    print(next);
  });

  const latestPrint = useRef(print);
  useEffect(() => {
    latestPrint.current = print;
  });
  useEffect(() => {
    if (!typed?.trim()) {
      return;
    }
    const timer = setTimeout(() => latestPrint.current(typed.trim()), SETTLE_MS);
    return () => clearTimeout(timer);
  }, [typed]);

  return (
    <section ref={section} id="top" className="land-ground relative z-10 flex min-h-svh flex-col">
      <header className="mx-auto flex w-full max-w-[90rem] items-center justify-between gap-4 px-5 pt-5 lg:px-12 lg:pt-8">
        <Link
          href="/"
          aria-label="Kataar"
          className="flex min-h-11 items-center gap-2.5 text-[1.75rem] leading-none"
        >
          <span className="display">Kataar</span>
          <span lang="hi" aria-hidden className="font-display text-[1.5rem] max-sm:hidden">
            कतार
          </span>
        </Link>
        <nav
          aria-label="Your account"
          className="flex min-w-0 items-center gap-4 font-bold sm:gap-7 sm:text-lg [&_a]:inline-flex [&_a]:min-h-11 [&_a]:items-center [&_a]:underline [&_a]:decoration-2 [&_a]:underline-offset-4"
        >
          {organization ? (
            <Link href={ROUTE.DASHBOARD} className="min-w-0">
              <span className="truncate">Open {organization.name}</span>
            </Link>
          ) : (
            <>
              {!visitor && <Link href={ROUTE.LOGIN}>Log in</Link>}
              <OpenStore />
            </>
          )}
        </nav>
      </header>

      <div className="mx-auto grid w-full max-w-[90rem] grow items-center gap-x-16 gap-y-8 px-5 pt-6 pb-8 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] lg:px-12 lg:pt-4 lg:pb-14">
        <div className="contents lg:block">
          <h1 className="display text-[clamp(3.25rem,15.5vw,4.5rem)] lg:text-[clamp(5rem,9.1vw,9.5rem)]">
            Sell out <br className="lg:hidden" />
            the big night
          </h1>
          <div className="relative z-10 max-lg:order-last">
            <p className="max-w-[34rem] text-xl leading-snug font-bold lg:mt-7 lg:text-2xl">
              Kataar sells tickets for events that fill up fast. Buyers pick their own seat where
              there are seats, and no place is ever sold twice.
            </p>
            <label className="mt-6 block max-w-[34rem] lg:mt-9">
              <span className="text-xl font-bold">Name your event</span>
              <input
                className="land-name mt-2"
                maxLength={32}
                autoComplete="off"
                spellCheck={false}
                enterKeyHint="done"
                value={typed ?? ''}
                placeholder={name}
                onFocus={() => setTyped((value) => value ?? '')}
                onKeyDown={(event) =>
                  event.key === KEYBOARD_KEY.ENTER && event.currentTarget.blur()
                }
                onChange={({ target }) => {
                  setTyped(target.value);
                  setName(target.value.trim() || seed);
                  keepEventName(target.value.trim());
                }}
              />
            </label>
            <div className="mt-7 flex flex-wrap gap-3.5">
              <OpenStore className="btn land-dark max-sm:grow" />
              <a href="#sale" className="btn max-sm:grow">
                See a sale
              </a>
            </div>
          </div>
        </div>

        <figure className="max-lg:mx-auto max-lg:w-[min(54vw,17rem)] lg:pr-4">
          <div className="land-stack mx-auto aspect-[4/5] w-full max-w-[34rem]">
            {stack.map((poster, i) => (
              <div
                key={poster.key}
                className="land-sheet"
                style={
                  {
                    '--depth': stack.length - 1 - i,
                    '--lean': `${((poster.key * 7) % 5) - 2}deg`,
                  } as CSSProperties
                }
              >
                <Poster
                  seed={poster.seed}
                  name={i === stack.length - 1 ? name : poster.seed}
                  className="size-full"
                />
              </div>
            ))}
          </div>
          <figcaption className="sr-only">
            A poster for {name}, drawn in code. Every event on Kataar gets one of its own.
          </figcaption>
        </figure>
      </div>
    </section>
  );
};
