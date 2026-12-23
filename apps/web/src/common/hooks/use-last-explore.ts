'use client';
import { useSyncExternalStore } from 'react';

const KEY = 'kataar:explore';
const neverChanges = () => () => undefined;
const unknown = () => null;

/** So that an event can lead back to the same filters. Per tab, which is how far "back" reaches. */
export function rememberExplore(href: string) {
  try {
    sessionStorage.setItem(KEY, href);
  } catch {
    // Storage may be switched off. Then there is no way back but the browser's own.
  }
}

function read(): string | null {
  try {
    return sessionStorage.getItem(KEY);
  } catch {
    return null;
  }
}

/** The last address of Explore in this tab, or null when it was never open here. */
export const useLastExplore = (): string | null => useSyncExternalStore(neverChanges, read, unknown);
