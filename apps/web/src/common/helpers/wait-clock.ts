/**
 * The wait that is on the screen: since the press on a link, or since the page's loader came up. Whatever has to wait next goes on from
 * there, so that two waits in a row are one, and nobody who has waited already looks at an empty page for a moment more.
 */
let wait: { began: number; withLoader: boolean } | null = null;

export const beginWait = (waited = 0, withLoader = false) => {
  wait = { began: performance.now() - waited, withLoader };
};

export const endWait = () => {
  wait = null;
};

export const waitSoFar = () =>
  wait ? { waited: performance.now() - wait.began, withLoader: wait.withLoader } : NONE;

export const NONE = { waited: 0, withLoader: false };
