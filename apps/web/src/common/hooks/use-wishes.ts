'use client';
import { useRouter } from 'next/navigation';
import { useEffect, useSyncExternalStore } from 'react';
import { keepForAfter, takeAfter } from '@/common/helpers/after-sign-in';
import { announceDone, announceFailed, Stopped } from '@/common/helpers/operation';
import { signInPath } from '@/common/helpers/sign-in-path';
import { wishSays } from '@/common/helpers/wish-says';
import { useAction } from '@/common/hooks/use-action';
import { ApiError } from '@/common/services/api';
import { useViewer } from '@/common/services/auth-client';
import { fetchWishes, setWish, type Wishes, type WishList } from '@/common/services/wishes';

// One copy for all cards of a page, and for one person. Signing out loads the page afresh, and with it this is gone.

const NONE: Wishes = { saved: [], waits: [] };
const AFTER = 'wish';
const CARRIED_ON = {};
let wishes = NONE;
let asked: { by: string; answer: Promise<void> } | null = null;
const listeners = new Set<() => void>();

const change = (next: Wishes) => {
  wishes = next;
  for (const tell of listeners) tell();
};
const show = (list: WishList, id: string, on: boolean) => change({ ...wishes, [list]: [...wishes[list].filter((one) => one !== id), ...(on ? [id] : [])] });
const listen = (tell: () => void) => {
  listeners.add(tell);
  return () => listeners.delete(tell);
};
const forget = () => {
  asked = null;
  change(NONE);
};

/** An extra: when it does not load, nobody is told, and the signs are as for something that was not saved. Saving twice does no harm. */
function load(email: string): Promise<void> {
  if (asked && asked.by !== email) forget();
  asked ??= {
    by: email,
    answer: fetchWishes().then(change, () => {
      asked = null;
    }),
  };
  return asked.answer;
}

/** Shows at once, and goes back when it was refused. */
async function put(list: WishList, id: string, on: boolean): Promise<void> {
  const before = wishes[list].includes(id);
  show(list, id, on);
  try {
    await setWish(list, id, on);
  } catch (failure) {
    show(list, id, before);
    throw failure;
  }
}

interface About {
  id: string;
  name: string;
}
const saysOf = (list: WishList, { id, name }: About, on: boolean) => wishSays(list, on, name, () => put(list, id, true));

/** What was pressed before signing in. */
async function carryOn(email: string): Promise<void> {
  const kept = takeAfter<About & { list: WishList }>(AFTER);
  if (!kept) return;
  await load(email);
  const says = saysOf(kept.list, kept, true);
  try {
    await put(kept.list, kept.id, true);
    announceDone(CARRIED_ON, says, undefined);
  } catch (failure) {
    announceFailed(CARRIED_ON, says, failure);
  }
}

/** What the signed-in person keeps for later. Nothing while nobody is known to be signed in. `quiet`: a crowd waits here, and only whoever presses asks. */
export function useWishes(email: string | null, quiet = false): Wishes {
  useEffect(() => {
    if (!email) return;
    if (!quiet) void load(email);
    void carryOn(email);
  }, [email, quiet]);
  return useSyncExternalStore(listen, () => wishes, () => NONE);
}

/** One event on one of the lists. Whoever is signed out is asked to sign in, in the store or in none, and it is done when they come back. */
export function useWish(list: WishList, event: About, { storeSlug, quiet }: { storeSlug: string | null; quiet?: boolean }) {
  const router = useRouter();
  const { viewer, signedOut } = useViewer();
  const email = viewer?.email ?? null;
  const on = useWishes(email, quiet)[list].includes(event.id);
  const { busy, run } = useAction();

  const askToSignIn = () => {
    forget();
    keepForAfter(AFTER, { list, id: event.id, name: event.name });
    router.push(signInPath(storeSlug, window.location.pathname + window.location.search));
  };
  const press = async () => {
    if (signedOut) return askToSignIn();
    const act = async () => {
      // Or the answer would come later and know nothing of this
      if (email) await load(email);
      try {
        await put(list, event.id, !on);
      } catch (failure) {
        if (!(failure instanceof ApiError && failure.status === 401)) throw failure;
        askToSignIn();
        throw new Stopped();
      }
    };
    await run(act, saysOf(list, event, !on));
  };
  return { on, busy, press: () => void press() };
}
