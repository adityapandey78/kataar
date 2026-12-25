// What this tab remembers. Not for anything that matters: storage may be switched off, and a new tab knows nothing.

const PREFIX = 'kataar:';

export const keepInTab = (key: string, value: string): void => {
  try {
    sessionStorage.setItem(PREFIX + key, value);
  } catch {
    // Then it is forgotten
  }
};

export const keptInTab = (key: string): string | null => {
  try {
    return sessionStorage.getItem(PREFIX + key);
  } catch {
    return null;
  }
};

export const forgetInTab = (key: string): void => {
  try {
    sessionStorage.removeItem(PREFIX + key);
  } catch {
    // Nothing was kept
  }
};
