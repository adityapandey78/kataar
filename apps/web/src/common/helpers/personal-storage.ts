/** What this device and this tab have kept of whoever was signed in, such as their place in a waiting room, is not for the next person who uses them. */
export const clearPersonalStorage = (): void => {
  try {
    for (const kept of [localStorage, sessionStorage]) {
      for (const key of Object.keys(kept)) {
        if (key.startsWith('kataar:')) {
          kept.removeItem(key);
        }
      }
    }
  } catch {
    // Storage is switched off, so nothing was kept
  }
};
