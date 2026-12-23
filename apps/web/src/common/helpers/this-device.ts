/** What this device has kept of whoever was signed in, such as their place in a waiting room, is not for the next person who uses it. */
export function forgetPerson(): void {
  try {
    for (const key of Object.keys(localStorage)) if (key.startsWith('kataar:')) localStorage.removeItem(key);
  } catch {
    // Storage is switched off, so nothing was kept
  }
}
