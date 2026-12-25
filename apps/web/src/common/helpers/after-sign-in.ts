import { forgetInTab, keepInTab, keptInTab } from '@/common/helpers/tab-store';

/** Long enough to find the code in a mailbox. Whoever signs in an hour later came for something else. */
const GOOD_FOR_MS = 15 * 60 * 1000;

/** What somebody was doing when they were asked to sign in, so that it goes on afterwards. In this tab and not in the address, which others get to see. */
export const keepForAfter = (key: string, what: object, now = Date.now()): void => keepInTab(key, JSON.stringify({ what, at: now }));

/** Null when there is nothing, or nothing recent. It is forgotten by being asked for. */
export function takeAfter<What extends object>(key: string, now = Date.now()): What | null {
  const kept = keptInTab(key);
  if (kept === null) return null;
  forgetInTab(key);
  try {
    const { what, at } = JSON.parse(kept) as { what: What; at: number };
    return now - at < GOOD_FOR_MS ? what : null;
  } catch {
    return null;
  }
}
