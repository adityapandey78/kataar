/** Whatever has to wait next goes on from there, so that two waits in a row are one. */
let currentWait: { startedAt: number; withLoader: boolean } | null = null;

export const startWait = (waitedMs = 0, withLoader = false) => {
  currentWait = { startedAt: performance.now() - waitedMs, withLoader };
};

export const endWait = () => {
  currentWait = null;
};

export const waitSoFar = () =>
  currentWait
    ? {
        waitedMs: performance.now() - currentWait.startedAt,
        withLoader: currentWait.withLoader,
      }
    : NO_WAIT;

export const NO_WAIT = { waitedMs: 0, withLoader: false };
