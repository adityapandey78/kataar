'use client';
import { type MouseEvent, useSyncExternalStore } from 'react';
import { keepInTab, keptInTab } from '@/common/helpers/tab-store';

const KEY = 'explore';
const neverChanges = () => () => undefined;
const read = () => keptInTab(KEY);
const unknown = () => null;

/** So that an event can lead back to the same filters. Per tab, which is how far "back" reaches. */
export const rememberExplore = (href: string) => keepInTab(KEY, href);

/** The last address of Explore in this tab, or null when it was never open here. */
export const useLastExplore = (): string | null =>
  useSyncExternalStore(neverChanges, read, unknown);

/**
 * For a link to that address. Goes back in the browser's history instead, which opens the list where they left it: as far down, with
 * every page they had opened. A browser that cannot tell where in the history it is follows the link, to the top of the list.
 */
export const backToExplore = (press: MouseEvent<HTMLAnchorElement>): void => {
  if (press.metaKey || press.ctrlKey || press.shiftKey || press.altKey) {
    return;
  } // in another tab or window
  const { href } = press.currentTarget;
  const { navigation } = window;
  const here = navigation?.currentEntry?.index ?? 0;
  const entry = navigation
    ?.entries()
    .slice(0, here)
    .findLast(({ url }) => url === href);
  if (!entry) {
    return;
  }
  press.preventDefault();
  navigation.traverseTo(entry.key);
};
