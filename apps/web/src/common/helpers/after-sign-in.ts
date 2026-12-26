import { MINUTE_MS } from '@kataar/shared';
import { removeFromTab, saveInTab, readFromTab } from '@/common/helpers/tab-storage';

/** Long enough to find the code in a mailbox. Whoever signs in an hour later came for something else. */
const VALID_FOR_MS = 15 * MINUTE_MS;

/** In this tab and not in the address, which others get to see. */
export const savePendingAction = (key: string, action: object, now = Date.now()): void =>
  saveInTab(key, JSON.stringify({ what: action, at: now }));

/** Null when there is nothing, or nothing recent. It is forgotten by being asked for, unless `isMine` says that it is for another page. */
export const takePendingAction = <Action extends object>(
  key: string,
  isMine: (action: Action) => boolean = () => true,
  now = Date.now(),
): Action | null => {
  const saved = readFromTab(key);
  if (saved === null) {
    return null;
  }
  try {
    const { what: action, at } = JSON.parse(saved) as { what: Action; at: number };
    const isRecent = now - at < VALID_FOR_MS;
    if (isRecent && !isMine(action)) {
      return null;
    }
    removeFromTab(key);
    return isRecent ? action : null;
  } catch {
    removeFromTab(key);
    return null;
  }
};

export const clearPendingAction = removeFromTab;
