'use client';
import { useRouter } from 'next/navigation';
import { useEffect, useSyncExternalStore } from 'react';
import { WISH_LIST, type WishList } from '@/common/constants/progress';
import {
  clearPendingAction,
  savePendingAction,
  takePendingAction,
} from '@/common/helpers/after-sign-in';
import {
  announceDone,
  announceFailed,
  ActionCancelledError,
} from '@/common/helpers/announce-result';
import { signInPath } from '@/common/helpers/sign-in-path';
import { wishMessages } from '@/common/helpers/wish-messages';
import { useAction } from '@/common/hooks/use-action';
import { useBotCheck } from '@/common/hooks/use-bot-check';
import { statusOf } from '@/common/services/api';
import { useViewer } from '@/common/services/auth-client';
import { fetchWishes, setWish } from '@/common/services/wishes';
import type { About, RunWithBotCheck } from '@/common/types/hooks';
import type { Wishes } from '@/common/types/services';

// Signing out loads the page afresh, and with it this is gone. In another tab it does not.

const NO_WISHES: Wishes = { [WISH_LIST.SAVED]: [], [WISH_LIST.WAITS]: [] };
const PENDING_WISH = 'wish';
const CARRIED_ON = {};
let wishes = NO_WISHES;
let loaded: { email: string; answer: Promise<void> } | null = null;
const listeners = new Set<() => void>();

const replaceWishes = (next: Wishes) => {
  wishes = next;
  for (const notify of listeners) {
    notify();
  }
};
const showWish = (list: WishList, eventId: string, isOn: boolean) => {
  const others = wishes[list].filter((id) => id !== eventId);
  replaceWishes({ ...wishes, [list]: isOn ? [...others, eventId] : others });
};
const subscribe = (notify: () => void) => {
  listeners.add(notify);
  return () => listeners.delete(notify);
};
const clearWishesOfOthers = (email: string | null) => {
  if (!loaded || loaded.email === email) {
    return;
  }
  loaded = null;
  replaceWishes(NO_WISHES);
};

/** When it does not load, nobody is told. Saving twice does no harm. */
const loadWishes = (email: string): Promise<void> => {
  clearWishesOfOthers(email);
  loaded ??= {
    email,
    answer: fetchWishes().then(replaceWishes, () => {
      loaded = null;
    }),
  };
  return loaded.answer;
};

const saveWish = async (
  runWithCheck: RunWithBotCheck,
  list: WishList,
  eventId: string,
  isOn: boolean,
): Promise<void> => {
  const wasOn = wishes[list].includes(eventId);
  showWish(list, eventId, isOn);
  try {
    await runWithCheck((check) => setWish(list, eventId, isOn, check));
  } catch (error) {
    showWish(list, eventId, wasOn);
    throw error;
  }
};

const messagesFor = (
  runWithCheck: RunWithBotCheck,
  list: WishList,
  { id, name }: About,
  isOn: boolean,
) => wishMessages(list, isOn, name, () => saveWish(runWithCheck, list, id, true));

const carryOnPendingWish = async (email: string, runWithCheck: RunWithBotCheck): Promise<void> => {
  const pending = takePendingAction<About & { list: WishList; on: boolean }>(PENDING_WISH);
  if (!pending) {
    return;
  }
  await loadWishes(email);
  const messages = messagesFor(runWithCheck, pending.list, pending, pending.on);
  try {
    await saveWish(runWithCheck, pending.list, pending.id, pending.on);
    announceDone(CARRIED_ON, messages, undefined);
  } catch (error) {
    announceFailed(CARRIED_ON, messages, error);
  }
};

/** `isQuiet`: a crowd waits here, and only whoever presses asks. */
export const useWishes = (email: string | null, isQuiet = false): Wishes => {
  useEffect(() => {
    clearWishesOfOthers(email);
    if (email && !isQuiet) {
      void loadWishes(email);
    }
  }, [email, isQuiet]);
  const current = useSyncExternalStore(
    subscribe,
    () => wishes,
    () => NO_WISHES,
  );
  return email ? current : NO_WISHES;
};

/** `check` has to be on the page, beside the button. */
export const useWish = (
  list: WishList,
  event: About,
  { storeSlug, isQuiet }: { storeSlug: string | null; isQuiet?: boolean },
) => {
  const router = useRouter();
  const { viewer, signedOut } = useViewer();
  const email = viewer?.email ?? null;
  const isOn = useWishes(email, isQuiet)[list].includes(event.id);
  const { busy, run } = useAction();
  const { runWithCheck, check } = useBotCheck();
  useEffect(() => {
    if (signedOut) {
      clearPendingAction(PENDING_WISH);
    }
    if (email) {
      void carryOnPendingWish(email, runWithCheck);
    }
  }, [signedOut, email, runWithCheck]);

  const askToSignIn = () => {
    clearWishesOfOthers(null);
    savePendingAction(PENDING_WISH, { list, id: event.id, name: event.name, on: !isOn });
    router.push(signInPath(storeSlug, window.location.pathname + window.location.search));
  };
  const toggle = async () => {
    if (signedOut) {
      return askToSignIn();
    }
    const save = async () => {
      // Or the answer would come later and know nothing of this
      if (email) {
        await loadWishes(email);
      }
      try {
        await saveWish(runWithCheck, list, event.id, !isOn);
      } catch (error) {
        const isSignedOut = statusOf(error) === 401;
        if (!isSignedOut) {
          throw error;
        }
        askToSignIn();
        throw new ActionCancelledError();
      }
    };
    await run(save, messagesFor(runWithCheck, list, event, !isOn));
  };
  return { isOn, busy, check, toggle: () => void toggle() };
};
