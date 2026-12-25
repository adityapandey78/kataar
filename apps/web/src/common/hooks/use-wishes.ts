'use client';
import { useRouter } from 'next/navigation';
import { useEffect, useSyncExternalStore } from 'react';
import { WISH_LIST, type WishList } from '@/common/constants/progress';
import { forgetAfter, keepForAfter, takeAfter } from '@/common/helpers/after-sign-in';
import { announceDone, announceFailed, Stopped } from '@/common/helpers/operation';
import { signInPath } from '@/common/helpers/sign-in-path';
import { wishSays } from '@/common/helpers/wish-says';
import { useAction } from '@/common/hooks/use-action';
import { useCheck } from '@/common/hooks/use-check';
import { ApiError } from '@/common/services/api';
import { useViewer } from '@/common/services/auth-client';
import { fetchWishes, setWish, type Wishes } from '@/common/services/wishes';

// One copy for all cards of a page, and for one person. Signing out loads the page afresh, and with it this is gone. In another tab it does not.

const NONE: Wishes = { [WISH_LIST.SAVED]: [], [WISH_LIST.WAITS]: [] };
const AFTER = 'wish';
const CARRIED_ON = {};
let wishes = NONE;
let asked: { by: string; answer: Promise<void> } | null = null;
const listeners = new Set<() => void>();

const change = (next: Wishes) => {
  wishes = next;
  for (const tell of listeners) {
    tell();
  }
};
const show = (list: WishList, id: string, on: boolean) =>
  change({ ...wishes, [list]: [...wishes[list].filter((one) => one !== id), ...(on ? [id] : [])] });
const listen = (tell: () => void) => {
  listeners.add(tell);
  return () => listeners.delete(tell);
};
/** What is kept for `email`, when it was somebody else until now. */
const startFor = (email: string | null) => {
  if (!asked || asked.by === email) {
    return;
  }
  asked = null;
  change(NONE);
};

/** An extra: when it does not load, nobody is told, and the signs are as for something that was not saved. Saving twice does no harm. */
const load = (email: string): Promise<void> => {
  startFor(email);
  asked ??= {
    by: email,
    answer: fetchWishes().then(change, () => {
      asked = null;
    }),
  };
  return asked.answer;
};

/** Sends a request, and once more with a solved check when the API asks for one. */
type Passing = ReturnType<typeof useCheck>['passing'];

/** Shows at once, and goes back when it was refused. */
const put = async (passing: Passing, list: WishList, id: string, on: boolean): Promise<void> => {
  const before = wishes[list].includes(id);
  show(list, id, on);
  try {
    await passing((check) => setWish(list, id, on, check));
  } catch (failure) {
    show(list, id, before);
    throw failure;
  }
};

interface About {
  id: string;
  name: string;
}
const saysOf = (passing: Passing, list: WishList, { id, name }: About, on: boolean) =>
  wishSays(list, on, name, () => put(passing, list, id, true));

/** What was pressed before signing in, or when the session had ended. */
const carryOn = async (email: string, passing: Passing): Promise<void> => {
  const kept = takeAfter<About & { list: WishList; on: boolean }>(AFTER);
  if (!kept) {
    return;
  }
  await load(email);
  const says = saysOf(passing, kept.list, kept, kept.on);
  try {
    await put(passing, kept.list, kept.id, kept.on);
    announceDone(CARRIED_ON, says, undefined);
  } catch (failure) {
    announceFailed(CARRIED_ON, says, failure);
  }
};

/** What the signed-in person keeps for later. Nothing while nobody is known to be signed in. `quiet`: a crowd waits here, and only whoever presses asks. */
export const useWishes = (email: string | null, quiet = false): Wishes => {
  useEffect(() => {
    startFor(email);
    if (email && !quiet) {
      void load(email);
    }
  }, [email, quiet]);
  const kept = useSyncExternalStore(
    listen,
    () => wishes,
    () => NONE,
  );
  return email ? kept : NONE;
};

/**
 * One event on one of the lists. Whoever is signed out is asked to sign in, in the store or in none, and it is done when they come back
 * to a page with such a button. `check` has to be on the page, beside the button.
 */
export const useWish = (
  list: WishList,
  event: About,
  { storeSlug, quiet }: { storeSlug: string | null; quiet?: boolean },
) => {
  const router = useRouter();
  const { viewer, signedOut } = useViewer();
  const email = viewer?.email ?? null;
  const on = useWishes(email, quiet)[list].includes(event.id);
  const { busy, run } = useAction();
  const { passing, check } = useCheck();
  useEffect(() => {
    if (signedOut) {
      forgetAfter(AFTER);
    }
    if (email) {
      void carryOn(email, passing);
    }
  }, [signedOut, email, passing]);

  const askToSignIn = () => {
    startFor(null);
    keepForAfter(AFTER, { list, id: event.id, name: event.name, on: !on });
    router.push(signInPath(storeSlug, window.location.pathname + window.location.search));
  };
  const press = async () => {
    if (signedOut) {
      return askToSignIn();
    }
    const act = async () => {
      // Or the answer would come later and know nothing of this
      if (email) {
        await load(email);
      }
      try {
        await put(passing, list, event.id, !on);
      } catch (failure) {
        if (!(failure instanceof ApiError && failure.status === 401)) {
          throw failure;
        }
        askToSignIn();
        throw new Stopped();
      }
    };
    await run(act, saysOf(passing, list, event, !on));
  };
  return { on, busy, check, press: () => void press() };
};
