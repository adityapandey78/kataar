'use client';
import { type MouseEvent, useSyncExternalStore } from 'react';
import { neverChanges } from '@/common/helpers/never-changes';
import { opensElsewhere } from '@/common/helpers/opens-elsewhere';
import { saveInTab, readFromTab } from '@/common/helpers/tab-storage';

const KEY = 'explore';
const read = () => readFromTab(KEY);
const unknown = () => null;

/** Per tab, which is how far "back" reaches. */
export const rememberExplore = (href: string) => saveInTab(KEY, href);

export const useLastExplore = (): string | null =>
  useSyncExternalStore(neverChanges, read, unknown);

/** Goes back in history, which opens the list where they left it. A browser that cannot tell where in the history it is follows the link. */
export const returnToExplore = (press: MouseEvent<HTMLAnchorElement>): void => {
  if (opensElsewhere(press)) {
    return;
  }
  const { href } = press.currentTarget;
  const { navigation } = window;
  const currentIndex = navigation?.currentEntry?.index ?? 0;
  const entry = navigation
    ?.entries()
    .slice(0, currentIndex)
    .findLast(({ url }) => url === href);
  if (!entry) {
    return;
  }
  press.preventDefault();
  navigation.traverseTo(entry.key);
};
