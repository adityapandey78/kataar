const logged = new WeakSet<object>();

/** Puts a failure into the console, once, however many places hear of it. The only file that may write there. */
export const logFailure = (failure: unknown): void => {
  if (failure instanceof Object) {
    if (logged.has(failure)) {
      return;
    }
    logged.add(failure);
  }
  // oxlint-disable-next-line no-console
  console.error(failure);
};
